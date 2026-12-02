package com.swiftdrop.operations.zones;

import com.swiftdrop.common.GlobalExceptionHandler;
import com.swiftdrop.operations.SecurityConfig;
import java.math.BigDecimal;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = CustomerDeliveryDistrictController.class)
@Import({GlobalExceptionHandler.class, SecurityConfig.class, OperationsMethodSecurity.class})
class CustomerDeliveryDistrictControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private ZoneRepository repository;

    @Test
    @WithMockUser(roles = "CUSTOMER")
    void returnsSortedDistinctDistrictsOnlyFromServedZones() throws Exception {
        when(repository.findAllByServedTrue()).thenReturn(List.of(
                new Zone("WEST", Set.of("Gampaha", "Colombo"), true, BigDecimal.valueOf(500)),
                new Zone("CENTRAL", Set.of("Kandy", "Gampaha"), true, BigDecimal.valueOf(600))));

        mockMvc.perform(get("/api/v1/customer/served-districts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0]").value("Colombo"))
                .andExpect(jsonPath("$[1]").value("Gampaha"))
                .andExpect(jsonPath("$[2]").value("Kandy"))
                .andExpect(jsonPath("$.length()").value(3));

        verify(repository).findAllByServedTrue();
    }

    @Test
    @WithMockUser(roles = "DISPATCHER")
    void deniesNonCustomerRoles() throws Exception {
        mockMvc.perform(get("/api/v1/customer/served-districts"))
                .andExpect(status().isForbidden());
    }
}
