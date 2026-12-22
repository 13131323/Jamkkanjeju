package com.jamkkanjeju.server.domain.mission.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.jamkkanjeju.server.support.MySqlIntegrationTestSupport;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/** 협동·보물찾기 초기 미션의 세 보상과 미션 장소·쿠폰 사용 장소를 검증한다. */
@SpringBootTest
@Transactional
class MissionRewardSeedIntegrationTest extends MySqlIntegrationTestSupport {
    @Autowired JdbcTemplate jdbc;

    /** 미션은 관광지(문화관광·체험관광·레저스포츠)에, 보상 쿠폰은 별도의 음식점에 연결된다. 유형별 10개다. */
    @ParameterizedTest
    @CsvSource({"cooperative_mission,감귤이,200", "treasure_mission,돌담이,100"})
    void 초기미션은_관광지에_있고_보상3종과_음식점_쿠폰을_가진다(String table, String characterName, int point) {
        assertThat(jdbc.queryForObject("select count(*) from " + table + " m "
                + "join ar_character a on a.id=m.ar_character_id "
                + "join location ml on ml.id=m.location_id "
                + "join coupon c on c.id=m.coupon_id "
                + "join location cl on cl.id=c.location_id "
                + "where a.name=? and m.point=? and m.status='ACTIVE' "
                + "and ml.category in ('문화관광', '체험관광', '레저스포츠') and cl.category='음식'",
                Integer.class, characterName, point)).isEqualTo(10);
    }
}
