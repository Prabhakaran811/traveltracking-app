package com.vtholidays.driver;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.location.LocationManager;
import android.content.Context;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.getcapacitor.PermissionState;
import java.net.URI;

@CapacitorPlugin(name = "TripTracking", permissions = {
    @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
})
public class TripTrackingPlugin extends Plugin {
    private RouteStore store;
    private boolean notificationsAsked;
    @Override public void load() { store = new RouteStore(getContext()); }
    @PluginMethod public void start(PluginCall call) {
        String owner = call.getString("owner"), client = call.getString("clientId");
        if (owner == null || client == null) { call.reject("Tracking requires a driver and trip"); return; }
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED &&
            ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            call.reject("Location permission is required for GPS tracking"); return;
        }
        LocationManager manager = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
        if (!manager.isProviderEnabled(LocationManager.GPS_PROVIDER) &&
            !manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
            call.reject("Turn on device location to record the trip route"); return;
        }
        if (Build.VERSION.SDK_INT >= 33 && !notificationsAsked &&
            getPermissionState("notifications") == PermissionState.PROMPT) {
            notificationsAsked = true;
            requestPermissionForAlias("notifications", call, "notificationResult");
            return;
        }
        try {
            Intent intent = new Intent(getContext(), TripTrackingService.class).putExtra("owner",owner).putExtra("clientId",client);
            ContextCompat.startForegroundService(getContext(), intent);
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                if (TripTrackingService.isRunning(owner, client)) call.resolve();
                else call.reject("Could not start the GPS location service");
            }, 750);
        } catch (RuntimeException error) { call.reject("Could not start GPS tracking"); }
    }
    @PermissionCallback private void notificationResult(PluginCall call) { start(call); }
    @PluginMethod public void stop(PluginCall call) {
        TripTrackingService.clearCredential();
        getContext().stopService(new Intent(getContext(), TripTrackingService.class));
        call.resolve();
    }
    @PluginMethod public void authorize(PluginCall call) {
        String owner=call.getString("owner"), client=call.getString("clientId"), token=call.getString("token"), endpoint=call.getString("endpoint");
        try {
            if(owner==null || client==null || token==null || endpoint==null) throw new IllegalArgumentException();
            URI uri=URI.create(endpoint);
            if(!"https".equals(uri.getScheme()) && !( "http".equals(uri.getScheme()) && (getContext().getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0)) throw new IllegalArgumentException();
            TripTrackingService.authorize(owner,client,endpoint,token);
            call.resolve();
        } catch (RuntimeException error) { call.reject("Invalid tracking configuration"); }
    }
    @PluginMethod public void queuedTrips(PluginCall call) {
        String owner = call.getString("owner");
        if(owner == null) {call.reject("Driver is required"); return;}
        try { call.resolve(new JSObject().put("ids", store.trips(owner))); }
        catch (Exception error) { call.reject("Could not read GPS queue"); }
    }
    @PluginMethod public void pending(PluginCall call) {
        String owner = call.getString("owner"), client = call.getString("clientId");
        if(owner == null || client == null) {call.reject("Driver and trip are required"); return;}
        try { call.resolve(new JSObject().put("points", store.pending(owner,client))); }
        catch(Exception error) { call.reject("Could not read GPS points"); }
    }
    @PluginMethod public void acknowledge(PluginCall call) {
        String owner = call.getString("owner"), client = call.getString("clientId");
        JSArray ids = call.getArray("ids");
        if(owner == null || client == null || ids == null) {call.reject("Missing GPS acknowledgement"); return;}
        try { store.ack(owner, client, ids); call.resolve(); }
        catch(Exception error) { call.reject("Could not save GPS acknowledgement"); }
    }
}
