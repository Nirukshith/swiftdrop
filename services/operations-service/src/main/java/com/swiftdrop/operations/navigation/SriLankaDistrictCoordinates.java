package com.swiftdrop.operations.navigation;

import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * Fallback city/center coordinates for the 25 Sri Lanka districts (ADR 002)
 * used when a parcel was booked without manual map pin coordinates.
 */
public final class SriLankaDistrictCoordinates {

    private static final Map<String, double[]> DISTRICT_CENTERS = Map.ofEntries(
        Map.entry("ampara", new double[] { 7.2975, 81.6722 }),
        Map.entry("anuradhapura", new double[] { 8.3114, 80.4037 }),
        Map.entry("badulla", new double[] { 6.9934, 81.0550 }),
        Map.entry("batticaloa", new double[] { 7.7170, 81.7010 }),
        Map.entry("colombo", new double[] { 6.9271, 79.8612 }),
        Map.entry("galle", new double[] { 6.0535, 80.2210 }),
        Map.entry("gampaha", new double[] { 7.0873, 80.0144 }),
        Map.entry("hambantota", new double[] { 6.1246, 81.1185 }),
        Map.entry("jaffna", new double[] { 9.6615, 80.0255 }),
        Map.entry("kalutara", new double[] { 6.5854, 79.9607 }),
        Map.entry("kandy", new double[] { 7.2906, 80.6337 }),
        Map.entry("kegalle", new double[] { 7.2513, 80.3464 }),
        Map.entry("kilinochchi", new double[] { 9.3803, 80.3770 }),
        Map.entry("kurunegala", new double[] { 7.4863, 80.3647 }),
        Map.entry("mannar", new double[] { 8.9810, 79.9044 }),
        Map.entry("matale", new double[] { 7.4675, 80.6234 }),
        Map.entry("matara", new double[] { 5.9549, 80.5550 }),
        Map.entry("monaragala", new double[] { 6.8728, 81.3507 }),
        Map.entry("mullaitivu", new double[] { 9.2671, 80.8142 }),
        Map.entry("nuwara eliya", new double[] { 6.9497, 80.7891 }),
        Map.entry("polonnaruwa", new double[] { 7.9403, 81.0188 }),
        Map.entry("puttalam", new double[] { 8.0408, 79.8394 }),
        Map.entry("ratnapura", new double[] { 6.7056, 80.3847 }),
        Map.entry("trincomalee", new double[] { 8.5874, 81.2152 }),
        Map.entry("vavuniya", new double[] { 8.7542, 80.4982 })
    );

    private SriLankaDistrictCoordinates() {
    }

    public static Optional<double[]> resolve(String district) {
        if (district == null || district.isBlank()) {
            return Optional.empty();
        }
        String normalized = district.trim()
            .replace('_', ' ')
            .replaceAll("\\s+", " ")
            .toLowerCase(Locale.ROOT);
        double[] coords = DISTRICT_CENTERS.get(normalized);
        return coords == null ? Optional.empty() : Optional.of(new double[] { coords[0], coords[1] });
    }
}
