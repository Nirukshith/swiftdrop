package com.swiftdrop.parcel.tracking;

import com.swiftdrop.common.security.CurrentUser;
import com.swiftdrop.parcel.parcel.ParcelQueryService;
import com.swiftdrop.parcel.parcel.ParcelResponse;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;
import java.util.regex.Pattern;

/** Read side for tracking and history. Reads parcels only through ParcelQueryService. */
@Service
class TrackingService {

    static final Pattern TRACKING_NUMBER = Pattern.compile("^SD-\\d{8}-[A-Z0-9]{6}$");

    private final ParcelQueryService parcelQueryService;
    private final CourierDirectoryClient courierDirectory;

    TrackingService(ParcelQueryService parcelQueryService, CourierDirectoryClient courierDirectory) {
        this.parcelQueryService = parcelQueryService;
        this.courierDirectory = courierDirectory;
    }

    Optional<PublicTrackingResponse> publicTracking(String trackingNumber) {
        if (trackingNumber == null || !TRACKING_NUMBER.matcher(trackingNumber).matches()) {
            return Optional.empty();
        }
        return parcelQueryService.findByTrackingNumber(trackingNumber)
                .map(parcel -> TrackingMapper.toPublic(parcel, parcelQueryService.findStatusHistory(parcel.id())));
    }

    /** ParcelQueryService checks access, including the JWT merchantId for merchant-owned parcels. */
    ParcelHistoryResponse history(String parcelId, CurrentUser caller) {
        ParcelResponse parcel = parcelQueryService.getAccessibleParcel(parcelId, caller);
        ParcelHistoryResponse history = TrackingMapper.toHistory(parcel, parcelQueryService.findStatusHistory(parcel.id()));
        if (!caller.isMerchant()) {
            return history;
        }
        return new ParcelHistoryResponse(history.parcelId(), history.trackingNumber(), history.currentStatus(),
                history.entries(), currentAssignment(parcel));
    }

    private ParcelHistoryResponse.AssignedCourier currentAssignment(ParcelResponse parcel) {
        String courierId = parcel.courierId();
        if (courierId == null || courierId.isBlank()) {
            return new ParcelHistoryResponse.AssignedCourier(null, ParcelHistoryResponse.AssignmentStatus.UNASSIGNED);
        }
        // The existing directory client uses a bounded timeout and returns no profile on failure.
        // Assignment comes from the parcel itself, so a failed name lookup never means unassigned.
        CourierDirectoryClient.DriverProfile profile = courierDirectory.findProfiles(List.of(courierId)).get(courierId);
        String name = profile == null || profile.name() == null || profile.name().isBlank()
                ? null : profile.name().trim();
        return new ParcelHistoryResponse.AssignedCourier(name, ParcelHistoryResponse.AssignmentStatus.ASSIGNED);
    }
}
