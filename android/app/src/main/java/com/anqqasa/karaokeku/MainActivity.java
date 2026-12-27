package com.anqqasa.karaokeku;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.app.UiModeManager;
import android.content.res.Configuration;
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
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebResourceResponse;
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
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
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
    private static final int REQ_MIC_VOICE = 14;
    private static final String REMOTE_URL = "https://karaokeku-delta.vercel.app/?remote=1";

    private WebView web;
    private FrameLayout root;
    private Scorer scorer;
    private SpeechRecognizer speech;
    private String voiceTarget = "home";
    private boolean pendingVoice = false;
    private File pendingInstallApk = null;
    private boolean awaitingInstallPermission = false;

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

        // Muat UI dengan origin https (berkas tetap dari aset lokal lewat
        // intercept di bawah): pemutar resmi YouTube menolak embed dari
        // origin file:// (error 150/153), terbukti di pengujian.
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return serveLocal(request);
            }
        });
        try {
            String html = new String(readAsset("www/index.html"), "UTF-8");
            web.loadDataWithBaseURL("https://karaokeku-delta.vercel.app/app/", html,
                    "text/html", "UTF-8", null);
        } catch (Exception e) {
            web.loadUrl("file:///android_asset/www/index.html");
        }
    }

    private byte[] readAsset(String name) throws Exception {
        try (InputStream in = getAssets().open(name)) {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[16384]; int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toByteArray();
        }
    }

    private WebResourceResponse serveLocal(WebResourceRequest request) {
        try {
            Uri uri = request.getUrl();
            if (!"karaokeku-delta.vercel.app".equals(uri.getHost())) return null;
            String path = uri.getPath() == null ? "" : uri.getPath();
            if (path.equals("/app/localfile")) {
                String filePath = uri.getQueryParameter("path");
                if (filePath == null) return null;
                File f = new File(filePath);
                if (!f.exists()) return null;
                String mime = filePath.toLowerCase().endsWith(".mp4") ? "video/mp4"
                        : filePath.toLowerCase().endsWith(".mkv") ? "video/x-matroska"
                        : filePath.toLowerCase().endsWith(".webm") ? "video/webm" : "audio/mpeg";
                String range = request.getRequestHeaders().get("Range");
                long len = f.length();
                if (range != null && range.startsWith("bytes=")) {
                    String[] parts = range.substring(6).split("-", 2);
                    long start = parts[0].isEmpty() ? 0 : Long.parseLong(parts[0]);
                    long end = (parts.length < 2 || parts[1].isEmpty()) ? len - 1
                            : Math.min(len - 1, Long.parseLong(parts[1]));
                    java.io.FileInputStream fis = new java.io.FileInputStream(f);
                    fis.skip(start);
                    InputStream limited = new java.io.FilterInputStream(fis) {
                        long remaining = end - start + 1;
                        @Override public int read(byte[] b, int off, int l) throws java.io.IOException {
                            if (remaining <= 0) return -1;
                            int n = super.read(b, off, (int) Math.min(l, remaining));
                            if (n > 0) remaining -= n;
                            return n;
                        }
                    };
                    java.util.Map<String, String> headers = new java.util.HashMap<>();
                    headers.put("Content-Range", "bytes " + start + "-" + end + "/" + len);
                    headers.put("Accept-Ranges", "bytes");
                    headers.put("Content-Length", String.valueOf(end - start + 1));
                    return new WebResourceResponse(mime, null, 206, "Partial Content", headers, limited);
                }
                java.util.Map<String, String> headers = new java.util.HashMap<>();
                headers.put("Accept-Ranges", "bytes");
                headers.put("Content-Length", String.valueOf(len));
                return new WebResourceResponse(mime, null, 200, "OK", headers,
                        new java.io.FileInputStream(f));
            }
            if (path.startsWith("/app/")) {
                String name = "www/" + path.substring(5);
                if (name.contains("..")) return null;
                String mime = name.endsWith(".css") ? "text/css"
                        : name.endsWith(".js") ? "text/javascript"
                        : name.endsWith(".jpg") ? "image/jpeg"
                        : name.endsWith(".ttf") ? "font/ttf" : "text/html";
                return new WebResourceResponse(mime, "UTF-8",
                        new java.io.ByteArrayInputStream(readAsset(name)));
            }
        } catch (Exception ignored) { }
        return null;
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
        s.setSupportZoom(false);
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

    @Override protected void onResume() {
        super.onResume(); applyImmersive();
        if (awaitingInstallPermission && pendingInstallApk != null && pendingInstallApk.exists()) {
            if (Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls()) {
                awaitingInstallPermission = false;
                installUpdate(pendingInstallApk);
            } else {
                callJs("window.onUpdateReady && onUpdateReady(true)");
            }
        }
    }

    @Override
    public void onBackPressed() {
        callJs("window.onAndroidBack && onAndroidBack()");
    }

    private void callJs(String script) {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(script, null); });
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
        if (requestCode == REQ_MIC_VOICE && pendingVoice) {
            pendingVoice = false;
            if (hasPerm(Manifest.permission.RECORD_AUDIO)) startVoiceSearch();
            else voiceError("Izin mikrofon belum diberikan, jadi pencarian suara tidak bisa jalan. Izinkan mikrofon atau ketik manual.");
        }
        callJs("window.onPermissionsChanged && onPermissionsChanged(" + permissionsJson() + ")");
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    // ---------- Update aplikasi ----------
    private void downloadAndInstall(String url, String expectedSha) {
        try {
            File dir = new File(getCacheDir(), "updates");
            if (!dir.exists()) dir.mkdirs();
            File out = new File(dir, "KaraokeKu.apk");
            File tmp = new File(dir, "KaraokeKu.apk.part");
            HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setConnectTimeout(20000); conn.setReadTimeout(60000);
            conn.setRequestProperty("User-Agent", "KaraokeKu-Android");
            if (conn.getResponseCode() != 200) throw new Exception("Server menjawab " + conn.getResponseCode());
            long total = conn.getContentLengthLong();
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            long doneTotal = 0;
            try (InputStream in = conn.getInputStream(); FileOutputStream fos = new FileOutputStream(tmp)) {
                byte[] buf = new byte[16384]; int n; long done = 0; int lastPct = -1;
                while ((n = in.read(buf)) > 0) {
                    fos.write(buf, 0, n); md.update(buf, 0, n); done += n;
                    if (total > 0) {
                        int pct = Math.min(99, (int) (done * 100 / total));
                        if (pct != lastPct) { lastPct = pct;
                            callJs("window.onUpdateProgress && onUpdateProgress(" + pct + ")"); }
                    }
                }
            }
            if (total > 0 && tmp.length() != total)
                throw new Exception("Unduhan tidak utuh (" + tmp.length() + " dari " + total + " byte). Coba lagi.");
            if (tmp.length() < 100000) throw new Exception("Berkas update terlalu kecil. Coba lagi.");
            if (expectedSha != null && !expectedSha.isEmpty()) {
                StringBuilder hex = new StringBuilder();
                for (byte b : md.digest()) hex.append(String.format("%02x", b));
                if (!hex.toString().equalsIgnoreCase(expectedSha.trim()))
                    throw new Exception("Berkas update tidak cocok (SHA-256 beda). Unduh dibatalkan.");
            }
            if (out.exists()) out.delete();
            if (!tmp.renameTo(out)) throw new Exception("Berkas update gagal disiapkan. Coba lagi.");
            pendingInstallApk = out;
            callJs("window.onUpdateProgress && onUpdateProgress(100)");
            boolean needsPermission = Build.VERSION.SDK_INT >= 26
                    && !getPackageManager().canRequestPackageInstalls();
            callJs("window.onUpdateReady && onUpdateReady(" + needsPermission + ")");
            runOnUiThread(() -> installUpdate(out));
        } catch (Exception e) {
            callJs("window.onUpdateError && onUpdateError("
                    + JSONObject.quote("Unduh update gagal: " + e.getMessage()) + ")");
        }
    }

    private void installUpdate(File apk) {
        pendingInstallApk = apk;
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            awaitingInstallPermission = true;
            callJs("window.onUpdateReady && onUpdateReady(true)");
            Intent settings = new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getPackageName()));
            startActivity(settings);
            return;
        }
        awaitingInstallPermission = false;
        Uri uri = Uri.parse("content://com.anqqasa.karaokeku.updateprovider/KaraokeKu.apk");
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(intent);
    }

    // ---------- Pencarian suara (bahasa Indonesia) ----------
    private void voiceError(String msg) {
        callJs("window.onVoiceError && onVoiceError(" + JSONObject.quote(voiceTarget)
                + "," + JSONObject.quote(msg) + ")");
    }
    private void stopVoiceSearch() {
        runOnUiThread(() -> {
            try { if (speech != null) { speech.cancel(); speech.destroy(); } } catch (Exception ignored) { }
            speech = null;
        });
    }
    private void startVoiceSearch() {
        runOnUiThread(() -> {
            if (!SpeechRecognizer.isRecognitionAvailable(this)) {
                voiceError("Perangkat ini tidak punya layanan pengenalan suara, jadi pencarian suara tidak bisa dipakai. Ketik judul lagunya manual ya.");
                return;
            }
            try { if (speech != null) { speech.cancel(); speech.destroy(); } } catch (Exception ignored) { }
            speech = SpeechRecognizer.createSpeechRecognizer(this);
            speech.setRecognitionListener(new RecognitionListener() {
                @Override public void onReadyForSpeech(Bundle p) {
                    callJs("window.onVoiceState && onVoiceState(" + JSONObject.quote(voiceTarget) + ",'listening')");
                }
                @Override public void onBeginningOfSpeech() { }
                @Override public void onRmsChanged(float rmsdB) {
                    double level = Math.max(0, Math.min(1, (rmsdB + 2) / 12.0));
                    callJs("window.onVoiceLevel && onVoiceLevel(" + level + ")");
                }
                @Override public void onBufferReceived(byte[] b) { }
                @Override public void onEndOfSpeech() {
                    callJs("window.onVoiceState && onVoiceState(" + JSONObject.quote(voiceTarget) + ",'processing')");
                }
                @Override public void onError(int error) {
                    String msg;
                    switch (error) {
                        case SpeechRecognizer.ERROR_NO_MATCH:
                            msg = "Suara belum tertangkap jelas. Coba sebutkan lagi judul lagunya, atau ketik manual."; break;
                        case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                            msg = "Tidak ada suara terdengar. Coba lagi, atau ketik manual."; break;
                        case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                            msg = "Izin mikrofon belum diberikan. Izinkan mikrofon atau ketik manual."; break;
                        case SpeechRecognizer.ERROR_NETWORK:
                        case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                        case SpeechRecognizer.ERROR_SERVER:
                            msg = "Layanan pengenalan suara bermasalah (jaringan/server). Coba lagi, atau ketik manual."; break;
                        case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:
                            msg = "Pengenalan suara sedang sibuk. Tunggu sebentar lalu coba lagi."; break;
                        case SpeechRecognizer.ERROR_AUDIO:
                            msg = "Mikrofon bermasalah. Periksa mikrofon, atau ketik manual."; break;
                        default:
                            msg = "Pencarian suara gagal di perangkat ini. Ketik judul lagunya manual ya."; break;
                    }
                    voiceError(msg);
                }
                @Override public void onResults(Bundle results) {
                    java.util.ArrayList<String> list =
                            results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    if (list != null && !list.isEmpty() && list.get(0) != null
                            && !list.get(0).trim().isEmpty()) {
                        callJs("window.onVoiceResult && onVoiceResult("
                                + JSONObject.quote(voiceTarget) + ","
                                + JSONObject.quote(list.get(0).trim()) + ")");
                    } else {
                        voiceError("Suara belum tertangkap jelas. Coba sebutkan lagi judul lagunya, atau ketik manual.");
                    }
                }
                @Override public void onPartialResults(Bundle partial) {
                    java.util.ArrayList<String> list =
                            partial.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    if (list != null && !list.isEmpty() && list.get(0) != null
                            && !list.get(0).trim().isEmpty()) {
                        callJs("window.onVoicePartial && onVoicePartial("
                                + JSONObject.quote(voiceTarget) + ","
                                + JSONObject.quote(list.get(0).trim()) + ")");
                    }
                }
                @Override public void onEvent(int eventType, Bundle params) { }
            });
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                    RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "id-ID");
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "id-ID");
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
            intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
            try {
                speech.startListening(intent);
            } catch (Exception e) {
                voiceError("Pencarian suara tidak bisa dimulai di perangkat ini. Ketik judul lagunya manual ya.");
            }
        });
    }

    public class Bridge {
        @JavascriptInterface public String getStatus() { return statusJson().toString(); }
        @JavascriptInterface public String getPermissions() { return permissionsJson().toString(); }
        @JavascriptInterface public String getRemoteUrl() { return REMOTE_URL; }

        @JavascriptInterface
        public String getDeviceInfo() {
            JSONObject o = new JSONObject();
            try {
                UiModeManager ui = (UiModeManager) getSystemService(Context.UI_MODE_SERVICE);
                boolean uiTv = ui != null
                        && ui.getCurrentModeType() == Configuration.UI_MODE_TYPE_TELEVISION;
                boolean leanback = getPackageManager()
                        .hasSystemFeature(PackageManager.FEATURE_LEANBACK);
                o.put("isTv", uiTv || leanback);
                o.put("uiModeTv", uiTv);
                o.put("leanback", leanback);
                o.put("model", Build.MODEL == null ? "" : Build.MODEL);
            } catch (Exception ignored) { }
            return o.toString();
        }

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

        @JavascriptInterface
        public void startVoiceSearch(String target) {
            voiceTarget = "panel".equals(target) ? "panel" : "home";
            if (!hasPerm(Manifest.permission.RECORD_AUDIO)) {
                pendingVoice = true;
                runOnUiThread(() -> requestPermissions(
                        new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC_VOICE));
                return;
            }
            MainActivity.this.startVoiceSearch();
        }

        @JavascriptInterface
        public void stopVoiceSearch() { MainActivity.this.stopVoiceSearch(); }

        @JavascriptInterface
        public void hideKeyboard() {
            runOnUiThread(() -> {
                try {
                    InputMethodManager imm = (InputMethodManager)
                            getSystemService(Context.INPUT_METHOD_SERVICE);
                    if (imm != null && web != null) {
                        imm.hideSoftInputFromWindow(web.getWindowToken(), 0);
                    }
                    if (web != null) web.clearFocus();
                } catch (Exception ignored) { }
            });
        }

        /** Pencarian dari IP perangkat ini; server hanya cadangan di JS. */
        @JavascriptInterface
        public void searchYouTube(String query, String token) {
            new Thread(() -> {
                try {
                    JSONObject result = SearchNative.search(query);
                    callJs("window.onNativeSearch && onNativeSearch("
                            + JSONObject.quote(token) + "," + result + ")");
                } catch (Exception e) {
                    callJs("window.onNativeSearchError && onNativeSearchError("
                            + JSONObject.quote(token) + ","
                            + JSONObject.quote(String.valueOf(e.getMessage())) + ")");
                }
            }, "karaokeku-search").start();
        }

        @JavascriptInterface
        public void downloadUpdate(String url, String sha256) {
            new Thread(() -> downloadAndInstall(url, sha256), "karaokeku-update").start();
        }

        @JavascriptInterface
        public void installDownloadedUpdate() {
            runOnUiThread(() -> {
                File apk = pendingInstallApk != null ? pendingInstallApk
                        : new File(getCacheDir(), "updates/KaraokeKu.apk");
                if (apk.exists() && apk.length() > 100000) installUpdate(apk);
                else callJs("window.onUpdateError && onUpdateError("
                        + JSONObject.quote("Berkas update belum ada. Ketuk Unduh & Pasang lagi.") + ")");
            });
        }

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
