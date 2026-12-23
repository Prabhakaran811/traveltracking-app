package com.vtholidays.driver;

import android.content.Context;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import android.location.Location;
import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONException;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.UUID;

final class RouteStore extends SQLiteOpenHelper {
    RouteStore(Context context) { super(context, "vt_route_points.db", null, 1); }
    @Override public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE points (pointId TEXT PRIMARY KEY, owner TEXT NOT NULL, clientId TEXT NOT NULL, latitude REAL NOT NULL, longitude REAL NOT NULL, accuracy REAL NOT NULL, capturedAt TEXT NOT NULL)");
        db.execSQL("CREATE INDEX points_owner_trip ON points(owner,clientId)");
    }
    @Override public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) { }
    void save(String owner, String clientId, Location location) {
        SimpleDateFormat utc = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        utc.setTimeZone(TimeZone.getTimeZone("UTC"));
        ContentValues values = new ContentValues();
        values.put("pointId", UUID.randomUUID().toString());
        values.put("owner", owner);
        values.put("clientId", clientId);
        values.put("latitude", location.getLatitude());
        values.put("longitude", location.getLongitude());
        values.put("accuracy", location.hasAccuracy() ? location.getAccuracy() : 100000);
        values.put("capturedAt", utc.format(new Date(location.getTime())));
        getWritableDatabase().insertOrThrow("points", null, values);
    }
    JSONArray trips(String owner) {
        JSONArray trips = new JSONArray();
        try (Cursor c = getReadableDatabase().rawQuery("SELECT DISTINCT clientId FROM points WHERE owner=?", new String[]{owner})) {
            while(c.moveToNext()) trips.put(c.getString(0));
        }
        return trips;
    }
    JSONArray pending(String owner, String clientId) throws JSONException {
        JSONArray result = new JSONArray();
        try (Cursor c = getReadableDatabase().rawQuery(
            "SELECT pointId,latitude,longitude,accuracy,capturedAt FROM points WHERE owner=? AND clientId=? ORDER BY rowid LIMIT 100",
            new String[]{owner,clientId})) {
            while(c.moveToNext()) {
                JSONObject point = new JSONObject();
                point.put("pointId", c.getString(0));
                point.put("latitude", c.getDouble(1));
                point.put("longitude", c.getDouble(2));
                point.put("accuracy", c.getDouble(3));
                point.put("capturedAt", c.getString(4));
                result.put(point);
            }
        }
        return result;
    }
    void ack(String owner, String clientId, JSONArray ids) throws JSONException {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            for (int i=0;i<ids.length();i++)
                db.delete("points", "owner=? AND clientId=? AND pointId=?", new String[]{owner,clientId,ids.getString(i)});
            db.setTransactionSuccessful();
        } finally { db.endTransaction(); }
    }
}
