package com.swiftdrop.operations.zones;

import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/customer")
@PreAuthorize("hasRole('CUSTOMER')")
public class CustomerDeliveryDistrictController {

    private final ZoneRepository repository;

    public CustomerDeliveryDistrictController(ZoneRepository repository) {
        this.repository = repository;
    }

    @GetMapping("/served-districts")
    public List<String> listServedDistricts() {
        return repository.findAllByServedTrue().stream()
                .flatMap(zone -> zone.getDistricts().stream())
                .distinct()
                .sorted()
                .toList();
    }
}
