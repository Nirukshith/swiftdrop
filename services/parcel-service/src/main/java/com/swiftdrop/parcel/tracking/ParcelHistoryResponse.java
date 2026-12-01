package com.swiftdrop.parcel.tracking;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.swiftdrop.parcel.parcel.ParcelStatus;

import java.util.List;

/** Authenticated status timeline (parcel-read.yaml ParcelHistoryResponse). */
public record ParcelHistoryResponse(
        String parcelId,
        String trackingNumber,
        ParcelStatus currentStatus,
        List<ParcelHistoryEntry> entries,
        @JsonInclude(JsonInclude.Include.NON_NULL) AssignedCourier assignedCourier
) {
    public ParcelHistoryResponse(String parcelId, String trackingNumber, ParcelStatus currentStatus,
                                 List<ParcelHistoryEntry> entries) {
        this(parcelId, trackingNumber, currentStatus, entries, null);
    }

    /** Merchant-safe current assignment; never includes a courier identifier or contact details. */
    public record AssignedCourier(String name, AssignmentStatus assignmentStatus) { }

    public enum AssignmentStatus { ASSIGNED, UNASSIGNED }
}
