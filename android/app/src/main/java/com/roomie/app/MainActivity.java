package com.roomie.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RoomieNotificationSettingsPlugin.class);
        registerPlugin(RoomieDeviceActionsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
