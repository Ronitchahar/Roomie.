package com.roomie.app;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "RoomieNotificationSettings")
public class RoomieNotificationSettingsPlugin extends Plugin {
    @PluginMethod
    public void checkStatus(PluginCall call) {
        JSObject status = new JSObject();
        status.put("notificationsEnabled", NotificationManagerCompat.from(getContext()).areNotificationsEnabled());
        int firebaseAppId = getContext().getResources().getIdentifier(
            "google_app_id",
            "string",
            getContext().getPackageName()
        );
        status.put("firebaseConfigured", firebaseAppId != 0);
        call.resolve(status);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent settingsIntent;
        Intent fallbackIntent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
            .setData(Uri.parse("package:" + getContext().getPackageName()));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settingsIntent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        } else {
            settingsIntent = fallbackIntent;
        }

        try {
            getActivity().startActivity(settingsIntent);
            call.resolve();
        } catch (ActivityNotFoundException error) {
            try {
                getActivity().startActivity(fallbackIntent);
                call.resolve();
            } catch (ActivityNotFoundException fallbackError) {
                call.reject("Android notification settings are not available.", fallbackError);
            }
        }
    }
}
