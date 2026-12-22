package com.jamkkanjeju.server.domain.map.integration;

import static com.jamkkanjeju.server.domain.map.support.MapModalFixtures.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.mockito.Mockito.*;

import com.jamkkanjeju.server.common.client.TourApiClient;
import com.jamkkanjeju.server.common.client.LocationImageCache;
import com.jamkkanjeju.server.domain.auth.entity.User;
import com.jamkkanjeju.server.domain.auth.jwt.JwtTokenProvider;
import com.jamkkanjeju.server.domain.home.entity.AcquiredCoupon;
import com.jamkkanjeju.server.domain.home.entity.Coupon;
import com.jamkkanjeju.server.domain.map.entity.Location;
import com.jamkkanjeju.server.support.MySqlIntegrationTestSupport;
import com.jayway.jsonpath.JsonPath;
import jakarta.persistence.EntityManager;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.data.redis.RedisConnectionFailureException;

/** 실제 인증·MySQL에서 수령 쿠폰 식별자와 사용자별 격리를 검증한다. */
@SpringBootTest(properties = {
        "app.dev-auth.enabled=false", "app.blob-storage.container=media",
        "app.jwt.secret-key=dGVzdC1zZWNyZXQta2V5LWZvci1qd3Qtc2lnbmluZy0zMmJ5dGVzIQ==",
        "app.jwt.access-token-expiration=30m", "app.jwt.refresh-token-expiration=14d"
})
@AutoConfigureMockMvc
@Transactional
class GetMapContentsCouponApiIntegrationTest extends MySqlIntegrationTestSupport {
    @Autowired EntityManager em;
    @Autowired MockMvc mvc;
    @Autowired JwtTokenProvider tokens;
    @MockitoBean TourApiClient images;
    @MockitoBean LocationImageCache cachedImages;

    private <T> T persist(T entity) { em.persist(entity); return entity; }

    @Test
    void 대표사진_Redis_장애는_지도홈_공통_500으로_반환한다() throws Exception {
        User current = persist(user(null, "map-cache-error@example.com"));
        persist(location(null, 9_000_000_111L));
        em.flush();
        when(cachedImages.getCachedLocationImageUrl(anyLong())).thenThrow(new RedisConnectionFailureException("test Redis outage"));
        mvc.perform(get("/api/v2/map/contents")
                        .header("Authorization", "Bearer " + tokens.createAccessToken(current).value())
                        .param("leftTopLatitude", "33.451").param("leftTopLongitude", "126.919")
                        .param("rightBottomLatitude", "33.449").param("rightBottomLongitude", "126.921")
                        .param("userLatitude", "33.45").param("userLongitude", "126.92")
                        .param("isClustered", "false"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.code").value("INTERNAL_SERVER_ERROR"));
    }

    @Test
    void 클러스터_조회는_Redis를_호출하지_않는다() throws Exception {
        User current = persist(user(null, "map-cache-cluster@example.com"));
        persist(location(null, 9_000_000_112L));
        em.flush();
        request(current, true);
        verifyNoInteractions(cachedImages);
    }

    private void acquire(User user, Coupon coupon) {
        persist(AcquiredCoupon.builder().user(user).coupon(coupon).acquiredAt(TIME).build());
    }

    private String request(User user, boolean clustered) throws Exception {
        return mvc.perform(get("/api/v2/map/contents")
                .header("Authorization", "Bearer " + tokens.createAccessToken(user).value())
                .param("leftTopLatitude", "33.451").param("leftTopLongitude", "126.919")
                .param("rightBottomLatitude", "33.449").param("rightBottomLongitude", "126.921")
                .param("userLatitude", "33.45").param("userLongitude", "126.92")
                .param("isClustered", Boolean.toString(clustered)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
    }

    @Test
    void 본인의_획득_쿠폰만_ID와_함께_반환하고_동일금액도_구분한다() throws Exception {
        User current = persist(user(null, "map-coupon-current@example.com"));
        User other = persist(user(null, "map-coupon-other@example.com"));
        Location target = persist(location(null, 9_000_000_101L));
        Location empty = persist(location(null, 9_000_000_102L));
        Coupon first = persist(Coupon.builder().location(target).couponPrice(1000).build());
        Coupon second = persist(Coupon.builder().location(target).couponPrice(1000).build());
        Coupon others = persist(Coupon.builder().location(target).couponPrice(2000).build());
        persist(Coupon.builder().location(target).couponPrice(3000).build());
        acquire(current, first);
        persist(AcquiredCoupon.builder().user(current).coupon(second).acquiredAt(TIME).usedAt(TIME).build());
        acquire(other, others);
        em.flush();
        String body = request(current, false);
        List<Number> ids = JsonPath.read(body, "$.locations[?(@.id == " + target.getId() + ")].receivedCoupons[*].couponId");
        assertThat(ids.stream().map(Number::longValue)).containsExactlyInAnyOrder(first.getId(), second.getId());
        List<Map<String, Object>> couponItems = JsonPath.read(body,
                "$.locations[?(@.id == " + target.getId() + ")].receivedCoupons[*]");
        for (Map<String, Object> item : couponItems) {
            assertThat(item).containsKey("usedAt");
            if (((Number) item.get("couponId")).longValue() == first.getId()) {
                assertThat(item.get("usedAt")).isNull();
            } else {
                assertThat(LocalDateTime.parse((String) item.get("usedAt"))).isEqualTo(TIME);
            }
        }
        List<Map<String, Object>> locations = JsonPath.read(body, "$.locations");
        assertThat(locations.stream().filter(it -> ((Number) it.get("id")).longValue() == empty.getId())
                .findFirst().orElseThrow().get("receivedCoupons")).isNull();
    }

    @Test
    void 간소_응답에는_수령쿠폰_필드를_추가하지_않는다() throws Exception {
        User current = persist(user(null, "map-coupon-cluster@example.com"));
        Location target = persist(location(null, 9_000_000_103L));
        acquire(current, persist(Coupon.builder().location(target).couponPrice(1000).build()));
        em.flush();
        assertThat(request(current, true)).doesNotContain("receivedCoupons", "couponId", "usedAt");
    }

    @Test
    void 간소_응답은_본인_획득_쿠폰의_사용처만_true이고_상세_응답과_일치한다() throws Exception {
        User current = persist(user(null, "map-coupon-flag-current@example.com"));
        User other = persist(user(null, "map-coupon-flag-other@example.com"));
        Location unused = persist(location(null, 9_000_000_121L));
        Location used = persist(location(null, 9_000_000_122L));
        Location othersOnly = persist(location(null, 9_000_000_123L));
        Location notAcquired = persist(location(null, 9_000_000_124L));
        Location noCoupon = persist(location(null, 9_000_000_125L));
        acquire(current, persist(Coupon.builder().location(unused).couponPrice(1000).build()));
        persist(AcquiredCoupon.builder().user(current).coupon(persist(Coupon.builder().location(used).couponPrice(1000).build()))
                .acquiredAt(TIME).usedAt(TIME).build());
        acquire(other, persist(Coupon.builder().location(othersOnly).couponPrice(1000).build()));
        persist(Coupon.builder().location(notAcquired).couponPrice(1000).build());
        em.flush();

        String clustered = request(current, true);
        String detail = request(current, false);
        Map<Location, Boolean> expected = Map.of(unused, true, used, true, othersOnly, false,
                notAcquired, false, noCoupon, false);
        expected.forEach((location, flag) -> {
            List<Boolean> flags = JsonPath.read(clustered, "$.locations[?(@.id == " + location.getId() + ")].hasReceivedCoupon");
            assertThat(flags).containsExactly(flag);
            List<Object> coupons = JsonPath.read(detail, "$.locations[?(@.id == " + location.getId() + ")].receivedCoupons");
            assertThat(coupons).hasSize(1);
            assertThat(coupons.getFirst() != null).isEqualTo(flag);
        });
        assertThat(clustered).doesNotContain("receivedCoupons");
    }
}
