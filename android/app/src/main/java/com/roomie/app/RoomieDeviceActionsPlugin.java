package com.roomie.app;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "RoomieDeviceActions")
public class RoomieDeviceActionsPlugin extends Plugin {
    private static final String GOOGLE_MAPS_PACKAGE = "com.google.android.apps.maps";

    @PluginMethod
    public void openDirections(PluginCall call) {
        String urlString = call.getString("url");
        if (urlString == null || !urlString.startsWith("https://www.google.com/maps/dir/")) {
            call.reject("Invalid Google Maps directions URL.");
            return;
        }

        Uri uri = Uri.parse(urlString);
        Intent mapsIntent = new Intent(Intent.ACTION_VIEW, uri);
        mapsIntent.setPackage(GOOGLE_MAPS_PACKAGE);
        mapsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

        try {
            getContext().startActivity(mapsIntent);
            JSObject result = new JSObject();
            result.put("target", "google_maps");
            call.resolve(result);
            return;
        } catch (ActivityNotFoundException ignored) {
            // Google Maps app is not available; fall back to an external browser or handler.
        }

        Intent browserIntent = new Intent(Intent.ACTION_VIEW, uri);
        browserIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(browserIntent);
            JSObject result = new JSObject();
            result.put("target", "external_browser");
            call.resolve(result);
        } catch (ActivityNotFoundException error) {
            call.reject("No application is available to open Google Maps directions.", error);
        }
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        Intent settingsIntent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
            .setData(Uri.parse("package:" + getContext().getPackageName()))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(settingsIntent);
            call.resolve();
        } catch (ActivityNotFoundException error) {
            call.reject("Android app settings are not available.", error);
        }
    }

    @PluginMethod
    public void openLocationSettings(PluginCall call) {
        Intent locationIntent = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(locationIntent);
            call.resolve();
        } catch (ActivityNotFoundException error) {
            Intent fallbackIntent = new Intent(Settings.ACTION_SETTINGS)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                getContext().startActivity(fallbackIntent);
                call.resolve();
            } catch (ActivityNotFoundException fallbackError) {
                call.reject("Android location settings are not available.", fallbackError);
            }
        }
    }
}
