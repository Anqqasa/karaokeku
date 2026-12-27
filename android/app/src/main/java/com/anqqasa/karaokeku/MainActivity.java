package com.anqqasa.karaokeku;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * KaraokeKu: aplikasi karaoke layar utama tablet/HP/TV.
 * Selalu layar penuh immersive. Browser/Vercel hanya remote ponsel lewat QR.
 */
public class MainActivity extends Activity {
    private static final int REQ_MIC = 11;
    private static final int REQ_NOTIF = 12;
    private static final int REQ_FILES = 13;
    private static final String REMOTE_URL = "https://karaokeku-delta.vercel.app/?remote=1";

    private WebView web;
    private FrameLayout root;
    private FrameLayout searchOverlay;
    private WebView searchWeb;
    private Scorer scorer;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0E2A23"));

        web = new WebView(this);
        configureWebView(web);
        web.addJavascriptInterface(new Bridge(), "KaraokeNative");
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> request.grant(request.getResources()));
            }
        });
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        applyImmersive();

        scorer = new Scorer(new Scorer.Callback() {
            @Override public void onLive(JSONObject data) { callJs("window.onScoreLive && onScoreLive(" + data + ")"); }
            @Override public void onResult(JSONObject data) { callJs("window.onScoreResult && onScoreResult(" + data + ")"); }
            @Override public void onError(String message) {
                callJs("window.onScoreError && onScoreError(" + JSONObject.quote(message) + ")");
            }
        });

        web.loadUrl("file:///android_asset/www/index.html");
    }

    private void configureWebView(WebView w) {
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        w.setBackgroundColor(Color.parseColor("#0E2A23"));
    }

    private void applyImmersive() {
        View decor = getWindow().getDecorView();
        decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applyImmersive();
    }

    @Override protected void onResume() { super.onResume(); applyImmersive(); }

    @Override
    public void onBackPressed() {
        if (searchOverlay != null && searchOverlay.getVisibility() == View.VISIBLE) {
            closeSearch();
            return;
        }
        callJs("window.onAndroidBack && onAndroidBack()");
    }

    private void callJs(String script) {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(script, null); });
    }

    // ---------- Pencarian YouTube resmi di dalam aplikasi ----------
    private void openYouTubeSearch(String query) {
        runOnUiThread(() -> {
            if (searchOverlay == null) buildSearchOverlay();
            searchOverlay.setVisibility(View.VISIBLE);
            applyImmersive();
            String q = Uri.encode(query + " karaoke");
            searchWeb.loadUrl("https://www.youtube.com/results?search_query=" + q);
        });
    }

    private void buildSearchOverlay() {
        searchOverlay = new FrameLayout(this);
        searchOverlay.setBackgroundColor(Color.parseColor("#0E2A23"));

        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(16), dp(10), dp(16), dp(10));
        bar.setBackgroundColor(Color.parseColor("#0E2A23"));

        Button back = new Button(this);
        back.setText("‹  Kembali ke KaraokeKu");
        back.setTextColor(Color.parseColor("#F4EAD8"));
        back.setBackgroundColor(Color.parseColor("#1D4438"));
        back.setOnClickListener(v -> closeSearch());
        bar.addView(back, new LinearLayout.LayoutParams(-2, dp(48)));

        TextView hint = new TextView(this);
        hint.setText("  Ketuk video karaoke yang dipilih, lagu langsung diputar layar penuh di KaraokeKu.");
        hint.setTextColor(Color.parseColor("#A9BDA9"));
        hint.setTextSize(15);
        bar.addView(hint, new LinearLayout.LayoutParams(0, -2, 1f));

        column.addView(bar, new LinearLayout.LayoutParams(-1, -2));

        searchWeb = new WebView(this);
        configureWebView(searchWeb);
        searchWeb.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String id = youtubeId(request.getUrl().toString());
                if (id != null) {
                    closeSearch();
                    callJs("window.onYouTubeChosen && onYouTubeChosen(" + JSONObject.quote(id) + ")");
                    return true;
                }
                return false;
            }
        });
        column.addView(searchWeb, new LinearLayout.LayoutParams(-1, 0, 1f));
        searchOverlay.addView(column, new FrameLayout.LayoutParams(-1, -1));
        root.addView(searchOverlay, new FrameLayout.LayoutParams(-1, -1));
    }

    private void closeSearch() {
        runOnUiThread(() -> {
            if (searchOverlay != null) searchOverlay.setVisibility(View.GONE);
            if (searchWeb != null) searchWeb.loadUrl("about:blank");
            applyImmersive();
        });
    }

    private static String youtubeId(String url) {
        if (url == null) return null;
        Matcher m = Pattern.compile("(?:youtube\\.com/(?:watch\\?[^#]*v=|shorts/|embed/|live/)|youtu\\.be/)([A-Za-z0-9_-]{6,})").matcher(url);
        return m.find() ? m.group(1) : null;
    }

    // ---------- File Saya ----------
    private void pickFiles() {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"audio/*", "video/*"});
        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        startActivityForResult(intent, REQ_FILES);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        applyImmersive();
        if (requestCode != REQ_FILES || resultCode != RESULT_OK || data == null) return;
        new Thread(() -> {
            JSONArray files = new JSONArray();
            try {
                if (data.getClipData() != null) {
                    for (int i = 0; i < data.getClipData().getItemCount(); i++) {
                        JSONObject f = importFile(data.getClipData().getItemAt(i).getUri());
                        if (f != null) files.put(f);
                    }
                } else if (data.getData() != null) {
                    JSONObject f = importFile(data.getData());
                    if (f != null) files.put(f);
                }
            } catch (Exception ignored) { }
            callJs("window.onFilesPicked && onFilesPicked(" + files + ")");
        }).start();
    }

    private JSONObject importFile(Uri uri) {
        try {
            String name = "lagu";
            try (Cursor c = getContentResolver().query(uri, null, null, null, null)) {
                if (c != null && c.moveToFirst()) {
                    int idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                    if (idx >= 0) name = c.getString(idx);
                }
            }
            String mime = getContentResolver().getType(uri);
            File dir = new File(getFilesDir(), "songs");
            if (!dir.exists()) dir.mkdirs();
            String safe = name.replaceAll("[^A-Za-z0-9._-]", "_");
            File dest = new File(dir, System.currentTimeMillis() + "_" + safe);
            try (InputStream in = getContentResolver().openInputStream(uri);
                 FileOutputStream out = new FileOutputStream(dest)) {
                byte[] buffer = new byte[65536];
                int n;
                while (in != null && (n = in.read(buffer)) > 0) out.write(buffer, 0, n);
            }
            JSONObject f = new JSONObject();
            f.put("name", name);
            f.put("path", dest.getAbsolutePath());
            f.put("mime", mime == null ? "" : mime);
            return f;
        } catch (Exception e) {
            return null;
        }
    }

    // ---------- Status & izin native ----------
    private JSONObject statusJson() {
        JSONObject o = new JSONObject();
        try {
            o.put("clock", new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date()));
            Intent battery = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (battery != null) {
                int level = battery.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                int scale = battery.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
                int status = battery.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
                o.put("battery", level >= 0 ? Math.round(level * 100f / scale) : -1);
                o.put("charging", status == BatteryManager.BATTERY_STATUS_CHARGING
                        || status == BatteryManager.BATTERY_STATUS_FULL);
            }
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            boolean online = false;
            String netLabel = "Offline";
            if (cm != null) {
                Network network = cm.getActiveNetwork();
                NetworkCapabilities caps = network == null ? null : cm.getNetworkCapabilities(network);
                if (caps != null) {
                    online = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
                    if (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) {
                        netLabel = "WiFi";
                        try {
                            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                            WifiInfo info = wm == null ? null : wm.getConnectionInfo();
                            String ssid = info == null ? null : info.getSSID();
                            if (ssid != null && !ssid.contains("unknown") && ssid.length() > 2) {
                                netLabel = ssid.replace("\"", "");
                            }
                        } catch (Exception ignored) { }
                    } else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) {
                        netLabel = "Data seluler";
                    } else if (online) {
                        netLabel = "Online";
                    }
                }
            }
            o.put("online", online);
            o.put("netLabel", netLabel);
        } catch (Exception ignored) { }
        return o;
    }

    private boolean hasPerm(String perm) {
        return checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED;
    }

    private JSONObject permissionsJson() {
        JSONObject o = new JSONObject();
        try {
            o.put("mic", hasPerm(Manifest.permission.RECORD_AUDIO));
            o.put("notif", Build.VERSION.SDK_INT < 33 || hasPerm(Manifest.permission.POST_NOTIFICATIONS));
            o.put("keepAwake", (getWindow().getAttributes().flags & WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) != 0);
        } catch (Exception ignored) { }
        return o;
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        applyImmersive();
        callJs("window.onPermissionsChanged && onPermissionsChanged(" + permissionsJson() + ")");
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    public class Bridge {
        @JavascriptInterface public String getStatus() { return statusJson().toString(); }
        @JavascriptInterface public String getPermissions() { return permissionsJson().toString(); }
        @JavascriptInterface public String getRemoteUrl() { return REMOTE_URL; }

        @JavascriptInterface
        public void requestPermission(String name) {
            runOnUiThread(() -> {
                if ("mic".equals(name)) {
                    requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
                } else if ("notif".equals(name) && Build.VERSION.SDK_INT >= 33) {
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIF);
                } else if ("files".equals(name)) {
                    pickFiles();
                }
            });
        }

        @JavascriptInterface public void pickFiles() { runOnUiThread(MainActivity.this::pickFiles); }
        @JavascriptInterface public void openYouTubeSearch(String query) { openYouTubeSearch(query); }

        @JavascriptInterface
        public void startScoring(String title) {
            if (!hasPerm(Manifest.permission.RECORD_AUDIO)) {
                callJs("window.onScoreError && onScoreError("
                        + JSONObject.quote("Penilaian butuh izin mikrofon. Izinkan di Pengaturan KaraokeKu, lalu putar lagu lagi.")
                        + ")");
                runOnUiThread(() -> requestPermissions(
                        new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC));
                return;
            }
            scorer.start(title);
        }

        @JavascriptInterface public void pauseScoring() { scorer.setPaused(true); }
        @JavascriptInterface public void resumeScoring() { scorer.setPaused(false); }
        @JavascriptInterface public void stopScoring(String reason) { scorer.stop(reason); }

        @JavascriptInterface
        public void setKeepAwake(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                callJs("window.onPermissionsChanged && onPermissionsChanged(" + permissionsJson() + ")");
            });
        }
    }
}
