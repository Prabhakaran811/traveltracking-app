package com.vtholidays.driver;

import com.getcapacitor.BridgeActivity;
import android.os.Bundle;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TripTrackingPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
