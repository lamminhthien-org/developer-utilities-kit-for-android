# Mock GPS Helper Guide

Developer Utilities Kit for Android supports setting mock GPS coordinates on both **Android Emulators** and **real Android devices** through a single `set_mock_gps` command.

---

## 1. Android Emulators

On emulator serials (e.g., `emulator-5554`), Developer Utilities Kit for Android calls the emulator console directly via ADB:

```bash
adb -s <serial> emu geo fix <lng> <lat> [alt]
```

> **Argument order matters:** `geo fix` takes **longitude first**, then **latitude**, and optional **altitude** (in meters).
>
> Example (Ho Chi Minh City):
> ```bash
> adb -s emulator-5554 emu geo fix 106.6297 10.8231 10
> ```

No helper APK or Developer Options change is required on emulators.

---

## 2. Real Android Devices

Android does not allow `adb` alone to inject mock GPS fixes on non-rooted physical devices. Instead, Developer Utilities Kit for Android emits an explicit broadcast intent that a lightweight helper APK receives and applies via Android's `LocationManager` test provider API.

### Broadcast Contract

| Field | Value | Type | Notes |
| --- | --- | --- | --- |
| Action | `com.developerutilitieskit.MOCK_LOCATION` | `String` | Intent action sent via `am broadcast` |
| Extra `lat` | Latitude (`-90.0` to `90.0`) | `Double` / `Float` | Parsed from `am broadcast --ef lat <value>` |
| Extra `lng` | Longitude (`-180.0` to `180.0`) | `Double` / `Float` | Parsed from `am broadcast --ef lng <value>` |
| Extra `alt` | Altitude in meters (default `0.0`) | `Double` / `Float` | Optional; parsed from `--ef alt <value>` |

Equivalent shell command sent by Developer Utilities Kit for Android:

```bash
adb -s <serial> shell am broadcast \
  -a com.developerutilitieskit.MOCK_LOCATION \
  --ef lat 10.8231 \
  --ef lng 106.6297 \
  --ef alt 10
```

> Note: `am broadcast --ef` passes a 32-bit `Float`. If you prefer 64-bit precision in your helper, you can also support `getDoubleExtra(...)` as a fallback or parse string extras if you customize the sender.

---

## 3. Device Setup

1. Install your helper APK on the target device (`adb install mock-gps-helper.apk`).
2. Enable **Developer Options** on the device.
3. Open **Settings → Developer Options → Select mock location app** and choose your helper app.
4. Keep the device unlocked (or ensure the helper app is allowed to run in the background) when sending coordinates.

---

## 4. Sample Kotlin `BroadcastReceiver`

### `AndroidManifest.xml`

```xml
<uses-permission android:name="android.permission.ACCESS_MOCK_LOCATION"
    tools:ignore="MockLocation,ProtectedPermissions" />
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />

<application ...>
    <receiver
        android:name=".MockLocationReceiver"
        android:exported="true">
        <intent-filter>
            <action android:name="com.developerutilitieskit.MOCK_LOCATION" />
        </intent-filter>
    </receiver>
</application>
```

### `MockLocationReceiver.kt`

```kotlin
package com.developerutilitieskit.gpshelper

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.location.Location
import android.location.LocationManager
import android.location.provider.ProviderProperties
import android.os.Build
import android.os.SystemClock
import android.util.Log

class MockLocationReceiver : BroadcastReceiver() {

    companion object {
        private const val TAG = "MockLocationReceiver"
        const val ACTION_MOCK_LOCATION = "com.developerutilitieskit.MOCK_LOCATION"
        private const val PROVIDER = LocationManager.GPS_PROVIDER
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ACTION_MOCK_LOCATION) return

        val lat = extractCoordinate(intent, "lat")
        val lng = extractCoordinate(intent, "lng")
        val alt = extractCoordinate(intent, "alt", default = 0.0)

        if (lat == null || lng == null) {
            Log.w(TAG, "Missing required lat/lng extras")
            return
        }

        val locationManager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager

        try {
            ensureTestProvider(locationManager)

            val mockLocation = Location(PROVIDER).apply {
                latitude = lat
                longitude = lng
                altitude = alt
                accuracy = 1.0f
                time = System.currentTimeMillis()
                elapsedRealtimeNanos = SystemClock.elapsedRealtimeNanos()
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    verticalAccuracyMeters = 1.0f
                }
            }

            locationManager.setTestProviderLocation(PROVIDER, mockLocation)
            Log.i(TAG, "Mock location set to lat=$lat, lng=$lng, alt=$alt")
        } catch (e: SecurityException) {
            Log.e(TAG, "Select this app under Developer Options -> Select mock location app", e)
        } catch (e: IllegalArgumentException) {
            Log.e(TAG, "Failed to update mock location provider", e)
        }
    }

    private fun extractCoordinate(intent: Intent, key: String, default: Double? = null): Double? {
        if (!intent.hasExtra(key)) return default
        return when (val raw = intent.extras?.get(key)) {
            is Float -> raw.toDouble()
            is Double -> raw
            is String -> raw.toDoubleOrNull() ?: default
            else -> default
        }
    }

    private fun ensureTestProvider(locationManager: LocationManager) {
        try {
            locationManager.addTestProvider(
                PROVIDER,
                false, false, false, false,
                true, true, true,
                ProviderProperties.POWER_USAGE_LOW,
                ProviderProperties.ACCURACY_FINE,
            )
        } catch (_: IllegalArgumentException) {
            // Test provider is already registered
        }
        locationManager.setTestProviderEnabled(PROVIDER, true)
    }
}
```

> **Android 12+ note:** `android.location.provider.ProviderProperties` is available on API 31+. For older API levels, use `android.location.Criteria.POWER_LOW` and `Criteria.ACCURACY_FINE`.

---

## 5. Quick Verification

1. Trigger a mock fix from Developer Utilities Kit for Android (or run the `am broadcast` command above).
2. Check logcat for confirmation:
   ```bash
   adb -s <serial> logcat -s MockLocationReceiver
   ```
3. Open a maps app or location-aware app to verify the updated coordinates.
