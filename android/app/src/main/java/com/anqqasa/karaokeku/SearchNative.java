package com.anqqasa.karaokeku;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Pencarian karaoke dari perangkat pengguna (IP perangkat, bukan IP server).
 * YouTube menolak sebagian IP server untuk query baru, jadi jalur perangkat
 * ini jalur utama; endpoint Vercel hanya cadangan. Kata "karaoke" ditambah
 * di belakang layar. Hasil: relevansi judul persis dulu, lalu karaoke,
 * lalu paling banyak ditonton; yang tidak mengizinkan embed diturunkan.
 */
public final class SearchNative {
    private SearchNative() { }

    private static final String[] USER_AGENTS = {
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0 Safari/537.36"
    };

    public static JSONObject search(String rawQuery) throws Exception {
        String q = rawQuery == null ? "" : rawQuery.trim();
        if (q.length() > 120) q = q.substring(0, 120);
        if (q.isEmpty()) throw new Exception("Kata pencarian kosong.");
        String query = q.toLowerCase(Locale.ROOT).contains("karaoke") ? q : q + " karaoke";
        Exception last = null;
        for (int attempt = 0; attempt < 3; attempt++) {
            try {
                String suffix = attempt == 0 ? "&hl=id&gl=ID"
                        : attempt == 1 ? "&hl=id&gl=ID&persist_hl=1"
                        : "&hl=en&gl=ID";
                String url = "https://www.youtube.com/results?search_query="
                        + URLEncoder.encode(query, "UTF-8") + suffix;
                String html = httpGet(url, USER_AGENTS[attempt % USER_AGENTS.length], 12000);
                List<JSONObject> items = parseResults(html, q);
                if (items.isEmpty()) throw new Exception("Data hasil pencarian tidak ditemukan.");
                markEmbeddable(items);
                sortItems(items, q);
                JSONObject out = new JSONObject();
                out.put("query", q);
                out.put("source", "device");
                JSONArray arr = new JSONArray();
                for (int i = 0; i < Math.min(30, items.size()); i++) arr.put(items.get(i));
                out.put("count", arr.length());
                out.put("items", arr);
                return out;
            } catch (Exception e) {
                last = e;
                if (attempt < 2) Thread.sleep(attempt == 0 ? 500 : 1100);
            }
        }
        throw last == null ? new Exception("Pencarian gagal.") : last;
    }

    static String httpGet(String url, String userAgent, int timeoutMs) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setConnectTimeout(timeoutMs);
        conn.setReadTimeout(timeoutMs);
        conn.setInstanceFollowRedirects(true);
        conn.setRequestProperty("User-Agent", userAgent);
        conn.setRequestProperty("Accept-Language", "id-ID,id;q=0.9,en;q=0.6");
        conn.setRequestProperty("Accept", "text/html,application/xhtml+xml");
        conn.setRequestProperty("Cookie", "CONSENT=YES+cb.20240101-00-p0.id+FX+001; SOCS=CAI");
        int code = conn.getResponseCode();
        if (code != 200) throw new Exception("YouTube menjawab " + code);
        try (InputStream in = conn.getInputStream();
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[32768];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > 6_000_000) break;
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } finally {
            conn.disconnect();
        }
    }

    /** Parse ytInitialData dari halaman hasil; dipakai juga untuk uji JVM. */
    public static List<JSONObject> parseResults(String html, String q) throws Exception {
        String json = extractInitialData(html);
        if (json == null) throw new Exception("Data hasil pencarian tidak ditemukan.");
        JSONObject data = new JSONObject(json);
        List<JSONObject> raw = new ArrayList<>();
        collect(data, raw);
        List<JSONObject> items = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (JSONObject v : raw) {
            String id = v.optString("videoId", "");
            if (id.isEmpty() || !seen.add(id)) continue;
            String viewsText = runsText(v.optJSONObject("viewCountText"));
            if (viewsText.isEmpty()) viewsText = runsText(v.optJSONObject("shortViewCountText"));
            JSONObject it = new JSONObject();
            it.put("id", id);
            it.put("title", runsText(v.optJSONObject("title")));
            String channel = runsText(v.optJSONObject("ownerText"));
            if (channel.isEmpty()) channel = runsText(v.optJSONObject("shortBylineText"));
            it.put("channel", channel);
            it.put("duration", runsText(v.optJSONObject("lengthText"))
                    .replaceFirst("^(\\d+)\\.(\\d{2})$", "$1:$2"));
            it.put("views", parseViews(viewsText));
            it.put("viewsText", viewsText.replaceFirst("(?i)\\s*x ditonton$", ""));
            it.put("thumbnail", "https://i.ytimg.com/vi/" + id + "/mqdefault.jpg");
            it.put("relevance", relevance(it.optString("title"), q));
            items.add(it);
        }
        sortItems(items, q);
        return items;
    }

    static String extractInitialData(String html) {
        int start = html.indexOf("var ytInitialData = ");
        if (start < 0) start = html.indexOf("ytInitialData = ");
        if (start < 0) return null;
        int brace = html.indexOf('{', start);
        if (brace < 0) return null;
        int depth = 0;
        boolean inString = false, escaped = false;
        for (int i = brace; i < html.length(); i++) {
            char c = html.charAt(i);
            if (inString) {
                if (escaped) escaped = false;
                else if (c == '\\') escaped = true;
                else if (c == '"') inString = false;
            } else if (c == '"') inString = true;
            else if (c == '{') depth++;
            else if (c == '}') {
                depth--;
                if (depth == 0) return html.substring(brace, i + 1);
            }
        }
        return null;
    }

    private static void collect(Object node, List<JSONObject> out) {
        if (node instanceof JSONObject) {
            JSONObject o = (JSONObject) node;
            JSONObject vr = o.optJSONObject("videoRenderer");
            if (vr != null && !vr.optString("videoId", "").isEmpty()) out.add(vr);
            JSONArray names = o.names();
            if (names != null) {
                for (int i = 0; i < names.length(); i++) collect(o.opt(names.optString(i)), out);
            }
        } else if (node instanceof JSONArray) {
            JSONArray a = (JSONArray) node;
            for (int i = 0; i < a.length(); i++) collect(a.opt(i), out);
        }
    }

    static String runsText(JSONObject r) {
        if (r == null) return "";
        String simple = r.optString("simpleText", "");
        if (!simple.isEmpty()) return simple;
        JSONArray runs = r.optJSONArray("runs");
        if (runs == null) return "";
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < runs.length(); i++) {
            JSONObject run = runs.optJSONObject(i);
            if (run != null) sb.append(run.optString("text", ""));
        }
        return sb.toString();
    }

    static long parseViews(String text) {
        if (text == null) return 0;
        Matcher m = Pattern.compile("([\\d.,]+)\\s*(rb|jt|M|K)?", Pattern.CASE_INSENSITIVE)
                .matcher(text.replace(".", ""));
        if (!m.find()) return 0;
        try {
            double n = Double.parseDouble(m.group(1).replace(",", "."));
            String suf = m.group(2) == null ? "" : m.group(2).toLowerCase(Locale.ROOT);
            if (suf.equals("rb") || suf.equals("k")) n *= 1e3;
            if (suf.equals("jt") || suf.equals("m")) n *= 1e6;
            return Math.round(n);
        } catch (Exception e) {
            return 0;
        }
    }

    private static String norm(String s) {
        return s == null ? "" : s.toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", " ").trim().replaceAll("\\s+", " ");
    }

    /**
     * Relevansi: kata pencarian di segmen judul lagu (sebelum tanda "-"
     * pertama) jauh lebih penting daripada hanya nama penyanyi sesudahnya.
     * "Nina - .Feast" mengalahkan "Love Moves In... - NINA" untuk q=Nina.
     */
    public static int relevance(String title, String q) {
        String query = norm(q == null ? "" : q.replaceAll("(?i)karaoke", " "));
        if (query.isEmpty()) return 0;
        String t = title == null ? "" : title;
        String[] segments = t.split("\\s+[-–—|]\\s+", 2);
        String head = norm(segments[0]);
        String whole = norm(t);
        int score = 0;
        if (head.equals(query)) score += 100;
        else if (head.startsWith(query + " ")) score += 90;
        else if ((" " + head + " ").contains(" " + query + " ")) score += 80;
        String[] tokens = query.split(" ");
        int headHits = 0, wholeHits = 0;
        for (String tok : tokens) {
            if (tok.length() < 2) continue;
            if ((" " + head + " ").contains(" " + tok + " ")) headHits++;
            if ((" " + whole + " ").contains(" " + tok + " ")) wholeHits++;
        }
        if (tokens.length > 0) {
            score += (int) Math.round(20.0 * headHits / tokens.length);
            score += (int) Math.round(5.0 * wholeHits / tokens.length);
        }
        return score;
    }

    private static boolean isKaraoke(String title) {
        return Pattern.compile("karaoke|instrumental|minus one|no vocal",
                Pattern.CASE_INSENSITIVE).matcher(title == null ? "" : title).find();
    }

    static void sortItems(List<JSONObject> items, String q) {
        Collections.sort(items, new Comparator<JSONObject>() {
            @Override public int compare(JSONObject a, JSONObject b) {
                int ea = a.optBoolean("embeddable", true) ? 1 : 0;
                int eb = b.optBoolean("embeddable", true) ? 1 : 0;
                if (ea != eb) return eb - ea;
                int ra = a.optInt("relevance", relevance(a.optString("title"), q));
                int rb = b.optInt("relevance", relevance(b.optString("title"), q));
                // Kelompok relevansi: beda kecil tidak mengalahkan urutan
                // ditonton, beda besar (judul persis vs penyanyi) menang.
                int ga = ra / 30, gb = rb / 30;
                if (ga != gb) return gb - ga;
                int ka = isKaraoke(a.optString("title")) ? 1 : 0;
                int kb = isKaraoke(b.optString("title")) ? 1 : 0;
                if (ka != kb) return kb - ka;
                long va = a.optLong("views"), vb = b.optLong("views");
                if (va != vb) return va < vb ? 1 : -1;
                return rb - ra;
            }
        });
    }

    private static void markEmbeddable(List<JSONObject> items) {
        int limit = Math.min(24, items.size());
        ExecutorService pool = Executors.newFixedThreadPool(8);
        List<Future<?>> futures = new ArrayList<>();
        for (int i = 0; i < limit; i++) {
            final JSONObject it = items.get(i);
            futures.add(pool.submit(() -> {
                try {
                    String url = "https://www.youtube.com/oembed?url="
                            + URLEncoder.encode("https://www.youtube.com/watch?v="
                            + it.optString("id"), "UTF-8") + "&format=json";
                    HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
                    conn.setConnectTimeout(5000);
                    conn.setReadTimeout(5000);
                    conn.setRequestProperty("User-Agent", USER_AGENTS[0]);
                    it.put("embeddable", conn.getResponseCode() == 200);
                    conn.disconnect();
                } catch (Exception e) {
                    try { it.put("embeddable", true); } catch (Exception ignored) { }
                }
            }));
        }
        for (Future<?> f : futures) {
            try { f.get(8, TimeUnit.SECONDS); } catch (Exception ignored) { }
        }
        pool.shutdownNow();
    }
}
