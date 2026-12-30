package com.jamkkanjeju.server.domain.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Locale;

/** 로그인 API의 요청 본문이다. */
public record LoginRequest(
        @NotBlank @Size(max = 255) String email,
        @NotBlank @Size(min = 8, max = 64) @Pattern(regexp = "^[!-~]+$") String password,
        @Size(max = 255) String deviceInfo
) {

    /** 로그인 요청값을 정규화한다. */
    // 로그인 아이디(email)는 이메일 형식이 아니어도 된다. 앞뒤 공백 제거 + 소문자 변환 후 검증·조회한다. 비밀번호는 변형하지 않는다.
    public LoginRequest {
        if (email != null) {
            email = email.strip().toLowerCase(Locale.ROOT);
        }
    }
}
