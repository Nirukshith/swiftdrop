package com.swiftdrop.parcel.tracking;

import com.swiftdrop.parcel.SecurityConfig;
import com.swiftdrop.parcel.parcel.Parcel;
import com.swiftdrop.parcel.parcel.ParcelQueryServiceImpl;
import com.swiftdrop.parcel.parcel.ParcelRepository;
import com.swiftdrop.parcel.parcel.ParcelStatus;
import com.swiftdrop.parcel.parcel.StatusHistory;
import com.swiftdrop.parcel.parcel.StatusHistoryRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.hamcrest.Matchers.nullValue;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Real ownership checks and JWT security, with only repositories and the internal directory stubbed. */
@WebMvcTest(ParcelHistoryController.class)
@Import({SecurityConfig.class, TrackingService.class, ParcelQueryServiceImpl.class})
class MerchantCourierHistoryTest {
    private static final String PARCEL_ID = "247f52b9-1658-4c06-a68c-a3c5405a0932";
    private static final String URL = "/api/v1/parcels/" + PARCEL_ID + "/history";
    @Autowired private MockMvc mvc;
    @MockitoBean private ParcelRepository parcels;
    @MockitoBean private StatusHistoryRepository history;
    @MockitoBean private CourierDirectoryClient directory;
    @MockitoBean private JwtDecoder jwtDecoder;
    private Parcel parcel;

    @BeforeEach
    void setup() {
        parcel = new Parcel();
        parcel.setId(PARCEL_ID);
        parcel.setTrackingNumber("SD-20261130-MER001");
        parcel.setMerchantId("merchant-a");
        parcel.setCustomerId("customer-a");
        parcel.setStatus(ParcelStatus.CREATED);
        when(parcels.findById(PARCEL_ID)).thenReturn(Optional.of(parcel));
        StatusHistory created = new StatusHistory(PARCEL_ID, ParcelStatus.CREATED, ParcelStatus.CREATED,
                "customer-a", "Parcel order created");
        created.setCreatedAt(Instant.parse("2026-11-30T08:00:00Z"));
        when(history.findByParcelIdOrderByCreatedAtAsc(PARCEL_ID)).thenReturn(List.of(created));
    }

    private RequestPostProcessor merchant(String merchantId) {
        return jwt().jwt(token -> token.subject("merchant-user").claim("role", "MERCHANT")
                .claim("merchantId", merchantId));
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = "   ")
    void unassignedIsNormalAndNeedsNoDirectoryCall(String courierId) throws Exception {
        parcel.setCourierId(courierId);
        mvc.perform(get(URL).with(merchant("merchant-a")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignedCourier.name").value(nullValue()))
                .andExpect(jsonPath("$.assignedCourier.assignmentStatus").value("UNASSIGNED"))
                .andExpect(jsonPath("$.entries[0].toStatus").value("CREATED"));
        verifyNoInteractions(directory);
    }

    @ParameterizedTest
    @EnumSource(ParcelStatus.class)
    void currentAssignmentIsIndependentOfDeliveryStatus(ParcelStatus deliveryStatus) throws Exception {
        parcel.setStatus(deliveryStatus);
        parcel.setCourierId("courier-a");
        when(directory.findProfiles(List.of("courier-a"))).thenReturn(Map.of("courier-a",
                new CourierDirectoryClient.DriverProfile("courier-a", "Courier A", "Motorbike", "Colombo")));
        mvc.perform(get(URL).with(merchant("merchant-a")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentStatus").value(deliveryStatus.name()))
                .andExpect(jsonPath("$.assignedCourier.length()").value(2))
                .andExpect(jsonPath("$.assignedCourier.name").value("Courier A"))
                .andExpect(jsonPath("$.assignedCourier.assignmentStatus").value("ASSIGNED"))
                .andExpect(jsonPath("$.assignedCourier.courierId").doesNotExist())
                .andExpect(jsonPath("$.assignedCourier.phone").doesNotExist());
        verify(directory).findProfiles(List.of("courier-a"));
    }

    @Test
    void reassignmentReadsTheNewCourierWithoutChangingStatusHistory() throws Exception {
        parcel.setCourierId("courier-a");
        when(directory.findProfiles(List.of("courier-a"))).thenReturn(Map.of("courier-a",
                new CourierDirectoryClient.DriverProfile("courier-a", "Courier A", null, null)));
        mvc.perform(get(URL).with(merchant("merchant-a")))
                .andExpect(jsonPath("$.assignedCourier.name").value("Courier A"));

        parcel.setCourierId("courier-b");
        when(directory.findProfiles(List.of("courier-b"))).thenReturn(Map.of("courier-b",
                new CourierDirectoryClient.DriverProfile("courier-b", "Courier B", null, null)));
        mvc.perform(get(URL).with(merchant("merchant-a")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignedCourier.name").value("Courier B"))
                .andExpect(jsonPath("$.entries.length()").value(1))
                .andExpect(jsonPath("$.entries[0].toStatus").value("CREATED"));
    }

    @Test
    void missingProfileRemainsAssignedAndDoesNotBreakHistory() throws Exception {
        parcel.setCourierId("courier-a");
        when(directory.findProfiles(List.of("courier-a"))).thenReturn(Map.of());
        mvc.perform(get(URL).with(merchant("merchant-a")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignedCourier.name").value(nullValue()))
                .andExpect(jsonPath("$.assignedCourier.assignmentStatus").value("ASSIGNED"))
                .andExpect(jsonPath("$.entries.length()").value(1));
    }

    @Test
    void otherMerchantIsDeniedBeforeHistoryOrCourierLookup() throws Exception {
        parcel.setCourierId("courier-a");
        mvc.perform(get(URL).with(merchant("merchant-b")).header("X-Merchant-Id", "merchant-a"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.assignedCourier").doesNotExist());
        verifyNoInteractions(history, directory);
    }

    @Test
    void anonymousIsDeniedBeforeAnyRead() throws Exception {
        mvc.perform(get(URL)).andExpect(status().isUnauthorized());
        verifyNoInteractions(parcels, history, directory);
    }

    @Test
    void customerHistoryKeepsItsShapeAndDoesNotLookUpACourier() throws Exception {
        parcel.setCourierId("courier-a");
        mvc.perform(get(URL).with(jwt().jwt(token -> token.subject("customer-a").claim("role", "CUSTOMER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignedCourier").doesNotExist());
        verifyNoInteractions(directory);
    }
}
