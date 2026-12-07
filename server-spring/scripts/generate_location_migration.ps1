#requires -Version 7.0
<#
제주 TourAPI 장소를 수집해 LOCATION 초기 데이터 마이그레이션(V2__insert_location.sql)을 생성한다.
문화관광·체험관광·레저스포츠는 전부, 음식은 무작위 30개만 포함한다.
Spring 서버·Maven·Python·DB 없이 PowerShell 7만 사용한다.
#>
[CmdletBinding()]
param(
    [switch]$DryRun,
    [switch]$Help,
    [int]$Seed
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$LocationCategories = [ordered]@{
    EV = '축제·공연·행사'
    EX = '체험관광'
    FD = '음식'
    SH = '쇼핑'
    VE = '문화관광'
    LS = '레저스포츠'
}
# 마이그레이션에 전부 포함하는 분류와 무작위로 일부만 포함하는 음식 분류
$IncludedCategories = @('문화관광', '체험관광', '레저스포츠')
$RestaurantCategory = '음식'
$RestaurantCount = 30
$LocationRadiusMeter = 100
$RowsPerPage = 1000
$SqlBatchSize = 200
$MigrationFileName = 'V2__insert_location.sql'
$InvariantCulture = [Globalization.CultureInfo]::InvariantCulture

# .env는 UTF-8로 읽고, 동일 이름의 프로세스 환경변수를 우선한다. 값은 로그에 출력하지 않는다.
function Read-ImportConfiguration {
    param([string]$ProjectRoot)
    $config = @{
        TOUR_API_BASE_URL = 'https://apis.data.go.kr/B551011/KorService2'
        TOUR_API_MOBILE_OS = 'ETC'
        TOUR_API_MOBILE_APP = 'tour-api'
    }
    $envPath = Join-Path $ProjectRoot '.env'
    if (Test-Path -LiteralPath $envPath) {
        foreach ($rawLine in [IO.File]::ReadAllLines($envPath, [Text.Encoding]::UTF8)) {
            $line = $rawLine.Trim()
            if (!$line -or $line.StartsWith('#') -or !$line.Contains('=')) { continue }
            $parts = $line.Split('=', 2)
            $config[$parts[0].Trim()] = $parts[1].Trim().Trim('"').Trim("'")
        }
    }
    foreach ($name in @('TOUR_API_BASE_URL', 'TOUR_API_SERVICE_KEY', 'TOUR_API_MOBILE_OS', 'TOUR_API_MOBILE_APP')) {
        $value = [Environment]::GetEnvironmentVariable($name, 'Process')
        if ($null -ne $value) { $config[$name] = $value }
    }
    if (!$config.ContainsKey('TOUR_API_SERVICE_KEY') -or [string]::IsNullOrWhiteSpace($config.TOUR_API_SERVICE_KEY)) {
        throw '.env의 TOUR_API_SERVICE_KEY에 디코딩된 원문 키를 설정하십시오.'
    }
    return $config
}

# 응답에서 누락될 수 있는 필드는 null로 읽는다.
function Get-ItemValue {
    param([Collections.IDictionary]$Item, [string]$Name)
    if ($Item.Contains($Name)) { return $Item[$Name] }
    return $null
}

# 유효한 contentId를 MySQL BIGINT 범위의 정수로 변환한다.
function ConvertTo-ContentId {
    param($Value)
    $id = 0L
    if (![long]::TryParse(([string]$Value).Trim(), [Globalization.NumberStyles]::Integer, $InvariantCulture, [ref]$id)) {
        throw 'TourAPI contentid가 유효한 BIGINT 정수가 아닙니다.'
    }
    if ($id -le 0) { throw 'TourAPI contentid는 양수여야 합니다.' }
    return $id
}

# 실제 DB의 좌표 CHECK도 만족하도록 유한성과 범위를 저장 전에 확인한다.
function ConvertTo-Coordinate {
    param($Value, [string]$Name, [long]$ContentId, [double]$Minimum, [double]$Maximum)
    $number = 0.0
    if (![double]::TryParse(([string]$Value).Trim(), [Globalization.NumberStyles]::Float, $InvariantCulture, [ref]$number) -or
            ![double]::IsFinite($number) -or $number -lt $Minimum -or $number -gt $Maximum) {
        throw "TourAPI 좌표가 올바르지 않습니다: contentId=$ContentId, field=$Name"
    }
    return $number
}

# 저장 대상 한 건의 필수값·길이를 모두 검증하고 현재 LOCATION 컬럼에 맞춘다.
function ConvertTo-LocationRow {
    param([Collections.IDictionary]$Item, [string]$Category)
    $contentId = ConvertTo-ContentId (Get-ItemValue $Item 'contentid')
    $title = ([string](Get-ItemValue $Item 'title')).Trim()
    $addressParts = @(
        ([string](Get-ItemValue $Item 'addr1')).Trim()
        ([string](Get-ItemValue $Item 'addr2')).Trim()
    ) | Where-Object { ![string]::IsNullOrWhiteSpace($_) }
    $address = $addressParts -join ' '
    if (!$title -or $title.Length -gt 100) { throw "장소명이 없거나 100자를 초과합니다: contentId=$contentId" }
    if (!$address -or $address.Length -gt 255) { throw "주소가 없거나 255자를 초과합니다: contentId=$contentId" }
    return [pscustomobject]@{
        ContentId = $contentId
        Title = $title
        Address = $address
        Category = $Category
        Radius = $LocationRadiusMeter
        Longitude = ConvertTo-Coordinate (Get-ItemValue $Item 'mapx') 'mapx' $contentId -180 180
        Latitude = ConvertTo-Coordinate (Get-ItemValue $Item 'mapy') 'mapy' $contentId -90 90
        # 목록 응답의 대표 사진은 별도 Redis 사전 적재에서만 사용하며 LOCATION에는 저장하지 않는다.
        RepresentativeImageUrl = Get-ListImageUrl $Item
    }
}

# 목록에 제공된 HTTP(S) 대표 사진만 사용한다. URL 부재는 사진 없음으로 확정하지 않는다.
function Get-ListImageUrl {
    param([Collections.IDictionary]$Item)
    foreach ($field in @('firstimage', 'firstimage2')) {
        $value = ([string](Get-ItemValue $Item $field)).Trim()
        $uri = $null
        if ([Uri]::TryCreate($value, [UriKind]::Absolute, [ref]$uri) -and $uri.Scheme -in @('http', 'https')) {
            return $value
        }
    }
    return $null
}

# 제주 전체를 마지막 페이지까지 조회한다. HTTP 예외에 키가 포함된 URL을 출력하지 않는다.
function Get-TourApiLocations {
    param([hashtable]$Config)
    $byContentId = [Collections.Generic.Dictionary[long, object]]::new()
    $seenIds = [Collections.Generic.HashSet[long]]::new()
    $pageNo = 1
    $fetched = 0
    $totalCount = $null
    $client = [Net.Http.HttpClient]::new()
    $client.Timeout = [TimeSpan]::FromSeconds(30)
    try {
        do {
            $params = [ordered]@{
                serviceKey = $Config.TOUR_API_SERVICE_KEY
                MobileOS = $Config.TOUR_API_MOBILE_OS
                MobileApp = $Config.TOUR_API_MOBILE_APP
                _type = 'json'
                lDongRegnCd = '50'
                numOfRows = $RowsPerPage
                pageNo = $pageNo
            }
            $query = ($params.GetEnumerator() | ForEach-Object {
                [Uri]::EscapeDataString($_.Key) + '=' + [Uri]::EscapeDataString([string]$_.Value)
            }) -join '&'
            $uri = $Config.TOUR_API_BASE_URL.TrimEnd('/') + '/areaBasedList2?' + $query
            try { $response = $client.GetAsync($uri).GetAwaiter().GetResult() }
            catch { throw "TourAPI 통신 실패: pageNo=$pageNo (요청 URL과 인증키는 출력하지 않습니다.)" }
            try {
                if (!$response.IsSuccessStatusCode) { throw "TourAPI HTTP 오류: pageNo=$pageNo, status=$([int]$response.StatusCode)" }
                $bodyText = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
                try { $payload = ConvertFrom-Json -InputObject $bodyText -AsHashtable }
                catch { throw "TourAPI JSON 응답 형식 오류: pageNo=$pageNo" }
            } finally { $response.Dispose() }
            if ($payload -isnot [Collections.IDictionary]) { throw "TourAPI 응답 형식 오류: pageNo=$pageNo" }
            $envelope = Get-ItemValue $payload 'response'
            if ($envelope -isnot [Collections.IDictionary]) { throw "TourAPI response 형식 오류: pageNo=$pageNo" }
            $header = Get-ItemValue $envelope 'header'
            if ($header -isnot [Collections.IDictionary] -or (Get-ItemValue $header 'resultCode') -ne '0000') {
                # resultMsg에도 요청 정보가 들어갈 수 있으므로 원문을 출력하지 않는다.
                throw "TourAPI 처리 실패: pageNo=$pageNo (인증키·사용승인·호출 한도를 확인하십시오.)"
            }
            $body = Get-ItemValue $envelope 'body'
            if ($body -isnot [Collections.IDictionary]) { throw "TourAPI body 형식 오류: pageNo=$pageNo" }
            $pageTotal = 0
            if (![int]::TryParse([string](Get-ItemValue $body 'totalCount'), [ref]$pageTotal) -or $pageTotal -lt 0) {
                throw "TourAPI totalCount 형식 오류: pageNo=$pageNo"
            }
            if ($null -ne $totalCount -and $totalCount -ne $pageTotal) {
                throw "TourAPI 조회 중 totalCount가 변경되었습니다: pageNo=$pageNo"
            }
            $responsePage = 0
            $responseRows = 0
            if (![int]::TryParse([string](Get-ItemValue $body 'pageNo'), [ref]$responsePage) -or $responsePage -ne $pageNo) {
                throw "TourAPI pageNo 불일치: pageNo=$pageNo"
            }
            $totalCount = $pageTotal
            $items = Get-ItemValue $body 'items'
            $pageItems = @()
            if ($items -is [Collections.IDictionary]) {
                $rawItems = Get-ItemValue $items 'item'
                if ($rawItems -is [Collections.IDictionary]) { $pageItems = @($rawItems) }
                elseif ($rawItems -is [array]) { $pageItems = $rawItems }
                elseif ($null -ne $rawItems -and $rawItems -ne '') { throw "TourAPI items 형식 오류: pageNo=$pageNo" }
            } elseif ($null -ne $items -and $items -ne '') { throw "TourAPI items 형식 오류: pageNo=$pageNo" }

            $expected = [Math]::Min($RowsPerPage, [Math]::Max(0, $totalCount - $fetched))
            if ($pageItems.Count -ne $expected -or
                    ![int]::TryParse([string](Get-ItemValue $body 'numOfRows'), [ref]$responseRows) -or
                    ($responseRows -ne $RowsPerPage -and $responseRows -ne $pageItems.Count)) {
                throw "TourAPI 페이지 건수 불일치: pageNo=$pageNo"
            }
            foreach ($item in $pageItems) {
                if ($item -isnot [Collections.IDictionary]) { throw "TourAPI 장소 형식 오류: pageNo=$pageNo" }
                $contentId = ConvertTo-ContentId (Get-ItemValue $item 'contentid')
                if (!$seenIds.Add($contentId)) { throw "TourAPI 중복 contentId: $contentId" }
                if (([string](Get-ItemValue $item 'lDongRegnCd')).Trim() -ne '50') {
                    throw "제주 이외 지역 또는 지역 코드 누락: contentId=$contentId"
                }
                $fetched++
                $code = ([string](Get-ItemValue $item 'lclsSystm1')).Trim()
                if (!$LocationCategories.Contains($code)) { continue }
                $row = ConvertTo-LocationRow $item $LocationCategories[$code]
                $byContentId[$row.ContentId] = $row
            }
            Write-Host "TourAPI page=$pageNo, 조회=$fetched/$totalCount, 도메인 대상=$($byContentId.Count)"
            if ($pageItems.Count -eq 0) { break }
            $pageNo++
        } while ($fetched -lt $totalCount)
    } finally { $client.Dispose() }
    if ($fetched -ne $totalCount) { throw "TourAPI 전체 건수 불일치: total=$totalCount, fetched=$fetched" }
    if ($byContentId.Count -eq 0) { throw '저장 대상 분류에 해당하는 TourAPI 장소가 없습니다.' }
    return $byContentId.Values | Sort-Object ContentId
}

# 포함 분류는 전부, 음식은 무작위 30개만 골라 contentId 오름차순으로 반환한다.
function Select-MigrationLocations {
    param([object[]]$Locations, [Nullable[int]]$RandomSeed)
    $included = @($Locations | Where-Object { $_.Category -in $IncludedCategories })
    $restaurants = @($Locations | Where-Object Category -eq $RestaurantCategory)
    if ($restaurants.Count -lt $RestaurantCount) {
        throw "음식 장소가 ${RestaurantCount}개보다 적습니다: $($restaurants.Count)개"
    }
    $randomArgs = @{ InputObject = $restaurants; Count = $RestaurantCount }
    if ($null -ne $RandomSeed) { $randomArgs.SetSeed = $RandomSeed }
    $pickedRestaurants = @(Get-Random @randomArgs)
    return @($included + $pickedRestaurants) | Sort-Object ContentId
}

# 마이그레이션 파일에서 읽을 수 있도록 문자열 리터럴로 쓴다. 역슬래시와 작은따옴표만 이스케이프한다.
function ConvertTo-SqlText {
    param([string]$Value)
    return "'" + $Value.Replace('\', '\\').Replace("'", "''") + "'"
}

# LOCATION INSERT 마이그레이션 본문을 만든다. ID는 지정하지 않고 contentId 오름차순으로 넣는다.
function New-LocationMigrationSql {
    param([object[]]$Locations)
    if ($Locations.Count -eq 0) { throw '빈 목록으로 마이그레이션을 생성할 수 없습니다.' }
    $sql = [Text.StringBuilder]::new()
    [void]$sql.AppendLine('-- scripts/generate_location_migration.ps1로 생성한 파일이다. 직접 수정하지 말고 스크립트를 다시 실행한다.')
    [void]$sql.AppendLine("-- TourAPI 제주 장소 중 $($IncludedCategories -join '·')는 전부, ${RestaurantCategory}은 무작위 ${RestaurantCount}개를 포함한다.")
    foreach ($category in @($IncludedCategories + $RestaurantCategory)) {
        $count = @($Locations | Where-Object Category -eq $category).Count
        [void]$sql.AppendLine("-- ${category}: ${count}개")
    }
    [void]$sql.AppendLine("-- 전체: $($Locations.Count)개 / 인증 반경: ${LocationRadiusMeter}m")
    for ($start = 0; $start -lt $Locations.Count; $start += $SqlBatchSize) {
        $last = [Math]::Min($start + $SqlBatchSize, $Locations.Count)
        $tuples = for ($index = $start; $index -lt $last; $index++) {
            $row = $Locations[$index]
            $values = @(
                $row.ContentId.ToString($InvariantCulture)
                (ConvertTo-SqlText $row.Title)
                (ConvertTo-SqlText $row.Address)
                (ConvertTo-SqlText $row.Category)
                $row.Radius.ToString($InvariantCulture)
                $row.Latitude.ToString('R', $InvariantCulture)
                $row.Longitude.ToString('R', $InvariantCulture)
            )
            '    (' + ($values -join ', ') + ')'
        }
        [void]$sql.AppendLine()
        [void]$sql.AppendLine('INSERT INTO `location` (`content_id`, `title`, `address`, `category`, `radius`, `latitude`, `longitude`)')
        [void]$sql.AppendLine('VALUES')
        [void]$sql.Append(($tuples -join ",`r`n"))
        [void]$sql.AppendLine(';')
    }
    return $sql.ToString()
}

# 수집·선택 후 미리보기 또는 마이그레이션 파일 생성을 수행한다. DB는 연결하지 않는다.
function Invoke-LocationMigrationGeneration {
    if ($Help) {
        Write-Host '사용: pwsh -File .\scripts\generate_location_migration.ps1 [-DryRun] [-Seed <정수>]'
        Write-Host "-DryRun: TourAPI 수집·검증·분류별 개수만 확인하고 $MigrationFileName 을 쓰지 않습니다."
        Write-Host '-Seed: 음식 무작위 선택의 시드. 같은 시드와 같은 TourAPI 응답이면 같은 30개를 고릅니다.'
        return
    }
    $projectRoot = Split-Path -Parent $PSScriptRoot
    $config = Read-ImportConfiguration $projectRoot
    $all = @(Get-TourApiLocations $config)
    $locations = @(Select-MigrationLocations $all $SeedValue)
    foreach ($category in @($IncludedCategories + $RestaurantCategory)) {
        $count = @($locations | Where-Object Category -eq $category).Count
        Write-Host "${category}: ${count}건"
    }
    Write-Host "마이그레이션 대상: $($locations.Count)건 / 반경: ${LocationRadiusMeter}m"
    if ($DryRun) { Write-Host '미리보기 완료: 파일을 쓰지 않았습니다.'; return }
    $path = Join-Path $projectRoot "src/main/resources/db/migration/$MigrationFileName"
    [IO.File]::WriteAllText($path, (New-LocationMigrationSql $locations), [Text.UTF8Encoding]::new($false))
    Write-Host "생성 완료: $path"
    Write-Host '기존 DB에는 반영되지 않습니다. 볼륨을 다시 만들고 앱을 기동하면 Flyway가 적용합니다.'
}

# dot-source는 검증용 함수 로딩만 수행하고 API 호출이나 파일 생성을 자동 실행하지 않는다.
if ($MyInvocation.InvocationName -ne '.') {
    # -Seed를 생략하면 매번 다른 음식 30개를 고른다.
    $SeedValue = if ($PSBoundParameters.ContainsKey('Seed')) { $Seed } else { $null }
    try { Invoke-LocationMigrationGeneration }
    catch { Write-Error $_.Exception.Message; exit 1 }
}
