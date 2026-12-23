package com.vtholidays.driver;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

public final class TripTrackingService extends Service implements LocationListener {
    private static final String CHANNEL = "trip_tracking";
    private static final int NOTIFICATION = 702;
    private static volatile Credential credential;
    private static volatile String runningOwner;
    private static volatile String runningTrip;
    private volatile String owner;
    private volatile String clientId;
    private LocationManager manager;
    private RouteStore store;
    private ScheduledExecutorService worker;
    private long lastCapture = -30000;

    private static final class Credential {
        final String owner, clientId, endpoint, token;
        Credential(String owner, String clientId, String endpoint, String token) {
            this.owner=owner; this.clientId=clientId; this.endpoint=endpoint; this.token=token;
        }
    }

    static void authorize(String owner, String clientId, String endpoint, String token) {
        credential = new Credential(owner, clientId, endpoint, token);
    }
    static void clearCredential() { credential = null; }
    static boolean isRunning(String owner, String clientId) {
        return owner.equals(runningOwner) && clientId.equals(runningTrip);
    }

    @Override public void onCreate() {
        super.onCreate();
        store = new RouteStore(this);
        manager = (LocationManager) getSystemService(LOCATION_SERVICE);
        worker = Executors.newSingleThreadScheduledExecutor();
        worker.scheduleWithFixedDelay(this::upload, 1, 30, TimeUnit.SECONDS);
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) { stopSelf(); return START_NOT_STICKY; }
        String requestedOwner = intent.getStringExtra("owner");
        String requestedClient = intent.getStringExtra("clientId");
        if (requestedOwner == null || requestedClient == null) { stopSelf(); return START_NOT_STICKY; }
        try {
            startForeground(NOTIFICATION, notification());
        } catch (RuntimeException error) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (requestedOwner.equals(owner) && requestedClient.equals(clientId)) return START_NOT_STICKY;
        manager.removeUpdates(this);
        owner = requestedOwner;
        clientId = requestedClient;
        lastCapture = -30000;
        boolean fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        if (!fine && !coarse) { stopSelf(); return START_NOT_STICKY; }
        try {
            if (fine) manager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 30000, 0, this, Looper.getMainLooper());
            if (coarse && manager.getAllProviders().contains(LocationManager.NETWORK_PROVIDER))
                manager.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 30000, 0, this, Looper.getMainLooper());
            runningOwner = owner;
            runningTrip = clientId;
        } catch (RuntimeException error) { stopSelf(); }
        return START_NOT_STICKY;
    }

    private Notification notification() {
        NotificationManager notifications = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) notifications.createNotificationChannel(new NotificationChannel(CHANNEL, "Active trip GPS", NotificationManager.IMPORTANCE_LOW));
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle("VT Holidays · GPS tracking")
            .setContentText("Recording your active trip route")
            .setContentIntent(open)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .build();
    }

    @Override public void onLocationChanged(Location location) {
        long elapsed = SystemClock.elapsedRealtime();
        if (elapsed - lastCapture < 28000 || System.currentTimeMillis() - location.getTime() > 120000) return;
        String currentOwner = owner, currentClient = clientId;
        if (currentOwner == null || currentClient == null) return;
        lastCapture = elapsed;
        try { store.save(currentOwner, currentClient, location); }
        catch (RuntimeException error) { lastCapture = -30000; }
    }

    private void upload() {
        Credential active = credential;
        if (active == null || !active.owner.equals(owner) || !active.clientId.equals(clientId)) return;
        HttpURLConnection connection = null;
        try {
            JSONArray points = store.pending(active.owner, active.clientId);
            if (points.length() == 0) return;
            connection = (HttpURLConnection) new URL(active.endpoint).openConnection();
            connection.setConnectTimeout(8000);
            connection.setReadTimeout(12000);
            connection.setInstanceFollowRedirects(false);
            connection.setRequestMethod("POST");
            connection.setRequestProperty("Authorization", "Bearer " + active.token);
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setDoOutput(true);
            byte[] bytes = new JSONObject().put("points", points).toString().getBytes(StandardCharsets.UTF_8);
            connection.setFixedLengthStreamingMode(bytes.length);
            try (java.io.OutputStream output = connection.getOutputStream()) { output.write(bytes); }
            int status = connection.getResponseCode();
            if ((status == 401 || status == 403) && active.owner.equals(owner) && active.clientId.equals(clientId)) {
                stopSelf();
                return;
            }
            if (status < 200 || status >= 300) return;
            ByteArrayOutputStream response = new ByteArrayOutputStream();
            try (InputStream input = connection.getInputStream()) {
                byte[] buffer = new byte[4096]; int count;
                while ((count = input.read(buffer)) != -1) { response.write(buffer,0,count); if(response.size() > 65536) return; }
            }
            JSONObject data = new JSONObject(response.toString("UTF-8")).getJSONObject("data");
            store.ack(active.owner, active.clientId, data.getJSONArray("acceptedIds"));
            store.ack(active.owner, active.clientId, data.getJSONArray("discardedIds"));
            if (!data.optBoolean("active", true) && active.owner.equals(owner) && active.clientId.equals(clientId)) stopSelf();
        } catch (Exception ignored) {
            // Keep unacknowledged samples for the next upload or foreground sync.
        } finally { if (connection != null) connection.disconnect(); }
    }

    @Override public void onDestroy() {
        owner = null;
        clientId = null;
        runningOwner = null;
        runningTrip = null;
        clearCredential();
        if (manager != null) manager.removeUpdates(this);
        if (worker != null) worker.shutdownNow();
        // The uploader may be finishing an acknowledgement using this store.
        // Close it after the worker exits rather than racing its SQLite writes.
        if (worker != null && store != null) {
            RouteStore closingStore = store;
            ScheduledExecutorService closingWorker = worker;
            new Thread(() -> {
                try { closingWorker.awaitTermination(30, TimeUnit.SECONDS); }
                catch (InterruptedException interrupted) { Thread.currentThread().interrupt(); }
                closingStore.close();
            }).start();
        }
        super.onDestroy();
    }
    @Override public IBinder onBind(Intent intent) { return null; }
    @Override public void onProviderEnabled(String provider) { }
    @Override public void onProviderDisabled(String provider) { }
    @Override public void onStatusChanged(String provider, int status, android.os.Bundle extras) { }
}
