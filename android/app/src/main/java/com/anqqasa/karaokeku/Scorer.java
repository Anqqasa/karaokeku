package com.anqqasa.karaokeku;

import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.media.audiofx.AcousticEchoCanceler;
import android.media.audiofx.AutomaticGainControl;
import android.media.audiofx.NoiseSuppressor;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Penilaian nyanyian lokal di perangkat.
 * - Peredam gema (AEC) + peredam bising (NS) native bila perangkat mendukung,
 *   supaya suara musik dari speaker tablet tidak ikut dinilai.
 * - Kalibrasi otomatis 3 detik pertama lagu: mengukur tingkat suara
 *   ruangan/musik latar; nyanyian hanya dihitung bila jelas di atas ambang itu.
 * - Nada yang sama persis dengan nada dominan musik latar saat kalibrasi dan
 *   tidak lebih keras dari latar diabaikan.
 * Suara tidak pernah diunggah; hanya angka ringkasan yang keluar.
 */
public class Scorer {
    public interface Callback {
        void onLive(JSONObject data);
        void onResult(JSONObject data);
        void onError(String message);
    }

    private static final int SAMPLE_RATE = 44100;
    private static final int FRAME = 2048;
    private static final long CALIBRATION_MS = 3000;

    private final Callback callback;
    private volatile boolean running = false;
    private volatile boolean paused = false;
    private Thread thread;
    private String title = "";
    private String stopReason = "ended";
    private boolean aecActive = false;
    private boolean nsActive = false;

    public Scorer(Callback callback) { this.callback = callback; }

    public synchronized void start(String songTitle) {
        stopInternal(false);
        title = songTitle == null ? "" : songTitle;
        stopReason = "ended";
        paused = false;
        running = true;
        thread = new Thread(this::runLoop, "karaokeku-scorer");
        thread.start();
    }

    public void setPaused(boolean p) { paused = p; }
    public boolean isRunning() { return running; }

    public synchronized void stop(String reason) {
        stopReason = reason == null ? "ended" : reason;
        stopInternal(true);
    }

    private void stopInternal(boolean deliver) {
        if (!running) return;
        running = false;
        Thread t = thread;
        thread = null;
        if (t != null) {
            try { t.join(1500); } catch (InterruptedException ignored) { }
        }
        if (!deliver) { /* hasil dibuang */ }
    }

    private void runLoop() {
        int minBuf = AudioRecord.getMinBufferSize(SAMPLE_RATE,
                AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        AudioRecord recorder = null;
        AcousticEchoCanceler aec = null;
        NoiseSuppressor ns = null;
        AutomaticGainControl agc = null;
        try {
            // VOICE_COMMUNICATION mengaktifkan jalur peredam gema di banyak perangkat.
            recorder = new AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION,
                    SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT, Math.max(minBuf, FRAME * 4));
            if (recorder.getState() != AudioRecord.STATE_INITIALIZED) {
                recorder.release();
                recorder = new AudioRecord(MediaRecorder.AudioSource.MIC,
                        SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO,
                        AudioFormat.ENCODING_PCM_16BIT, Math.max(minBuf, FRAME * 4));
            }
            if (recorder.getState() != AudioRecord.STATE_INITIALIZED) {
                callback.onError("Mikrofon tidak bisa dibuka. Periksa izin mikrofon KaraokeKu.");
                running = false;
                return;
            }
            int session = recorder.getAudioSessionId();
            if (AcousticEchoCanceler.isAvailable()) {
                aec = AcousticEchoCanceler.create(session);
                if (aec != null) { aec.setEnabled(true); aecActive = aec.getEnabled(); }
            }
            if (NoiseSuppressor.isAvailable()) {
                ns = NoiseSuppressor.create(session);
                if (ns != null) { ns.setEnabled(true); nsActive = ns.getEnabled(); }
            }
            if (AutomaticGainControl.isAvailable()) {
                agc = AutomaticGainControl.create(session);
                if (agc != null) agc.setEnabled(false); // jangan pompa volume latar
            }
            recorder.startRecording();

            short[] buf = new short[FRAME];
            long startedAt = System.currentTimeMillis();
            List<Double> calRms = new ArrayList<>();
            List<Double> calPitch = new ArrayList<>();
            double threshold = 0.03;
            double backgroundPitch = 0;

            long totalFrames = 0, voicedFrames = 0, nearNoteFrames = 0;
            List<Double> voicedPitches = new ArrayList<>();
            double lastPitch = 0;
            long stablePairs = 0, pitchPairs = 0;
            long lastLiveAt = 0;

            while (running) {
                int read = recorder.read(buf, 0, FRAME);
                if (read <= 0) { Thread.sleep(10); continue; }
                if (paused) { Thread.sleep(60); continue; }
                double rms = rms(buf, read);
                double pitch = detectPitch(buf, read);
                long elapsed = System.currentTimeMillis() - startedAt;
                boolean calibrating = elapsed < CALIBRATION_MS;

                if (calibrating) {
                    calRms.add(rms);
                    if (pitch > 0) calPitch.add(pitch);
                    if (elapsed + 60 >= CALIBRATION_MS && !calRms.isEmpty()) {
                        double med = median(calRms);
                        threshold = Math.max(med * 1.9, 0.018);
                        backgroundPitch = calPitch.isEmpty() ? 0 : median(calPitch);
                    }
                } else {
                    totalFrames++;
                    boolean loudEnough = rms > threshold;
                    boolean sameAsBackground = backgroundPitch > 0 && pitch > 0
                            && Math.abs(semitoneDiff(pitch, backgroundPitch)) < 0.5
                            && rms < threshold * 1.6;
                    boolean voiced = loudEnough && pitch > 0 && !sameAsBackground;
                    if (voiced) {
                        voicedFrames++;
                        voicedPitches.add(pitch);
                        double cents = Math.abs(centsFromNearestNote(pitch));
                        if (cents < 35) nearNoteFrames++;
                        if (lastPitch > 0) {
                            pitchPairs++;
                            if (Math.abs(semitoneDiff(pitch, lastPitch)) < 0.6) stablePairs++;
                        }
                        lastPitch = pitch;
                    } else {
                        lastPitch = 0;
                    }
                }

                long now = System.currentTimeMillis();
                if (now - lastLiveAt > 220) {
                    lastLiveAt = now;
                    JSONObject live = new JSONObject();
                    live.put("calibrating", calibrating);
                    live.put("level", Math.min(1.0, rms * 4));
                    live.put("pitch", pitch);
                    live.put("note", pitch > 0 ? noteName(pitch) : "");
                    live.put("aec", aecActive);
                    live.put("ns", nsActive);
                    callback.onLive(live);
                }
            }

            long seconds = Math.max(0, (System.currentTimeMillis() - startedAt - CALIBRATION_MS) / 1000);
            double activity = totalFrames == 0 ? 0 : (double) voicedFrames / totalFrames;
            double accuracy = voicedFrames == 0 ? 0 : (double) nearNoteFrames / voicedFrames;
            double stability = pitchPairs == 0 ? 0 : (double) stablePairs / pitchPairs;
            int scorePitch = (int) Math.round(accuracy * 100);
            int scoreStability = (int) Math.round(stability * 100);
            int scoreActivity = (int) Math.round(Math.min(1.0, activity * 1.6) * 100);
            int total = (int) Math.round(scorePitch * 0.45 + scoreStability * 0.30 + scoreActivity * 0.25);
            if (voicedFrames < 12) total = Math.min(total, 35);

            JSONObject result = new JSONObject();
            result.put("title", title);
            result.put("reason", stopReason);
            result.put("seconds", seconds);
            result.put("voicedSeconds", Math.round(voicedFrames * FRAME * 10.0 / SAMPLE_RATE) / 10.0);
            result.put("score", total);
            result.put("pitch", scorePitch);
            result.put("stability", scoreStability);
            result.put("activity", scoreActivity);
            result.put("aec", aecActive);
            result.put("ns", nsActive);
            result.put("enough", voicedFrames >= 12);
            callback.onResult(result);
        } catch (Exception e) {
            callback.onError("Penilaian berhenti: " + e.getMessage());
        } finally {
            running = false;
            try { if (recorder != null) { recorder.stop(); recorder.release(); } } catch (Exception ignored) { }
            try { if (aec != null) aec.release(); } catch (Exception ignored) { }
            try { if (ns != null) ns.release(); } catch (Exception ignored) { }
            try { if (agc != null) agc.release(); } catch (Exception ignored) { }
        }
    }

    private static double rms(short[] buf, int n) {
        double sum = 0;
        for (int i = 0; i < n; i++) { double v = buf[i] / 32768.0; sum += v * v; }
        return Math.sqrt(sum / Math.max(1, n));
    }

    /** Autokorelasi sederhana, rentang nada manusia 70–1000 Hz. */
    private static double detectPitch(short[] buf, int n) {
        int minLag = SAMPLE_RATE / 1000;
        int maxLag = Math.min(SAMPLE_RATE / 70, n - 1);
        double best = 0;
        int bestLag = -1;
        double energy = 0;
        for (int i = 0; i < n; i++) energy += (double) buf[i] * buf[i];
        if (energy <= 0) return 0;
        for (int lag = minLag; lag <= maxLag; lag++) {
            double corr = 0;
            for (int i = 0; i + lag < n; i++) corr += (double) buf[i] * buf[i + lag];
            corr /= energy;
            if (corr > best) { best = corr; bestLag = lag; }
        }
        if (bestLag < 0 || best < 0.55) return 0;
        return (double) SAMPLE_RATE / bestLag;
    }

    private static double semitoneDiff(double a, double b) {
        return 12.0 * (Math.log(a / b) / Math.log(2));
    }

    private static double centsFromNearestNote(double freq) {
        double midi = 69 + 12 * (Math.log(freq / 440.0) / Math.log(2));
        return (midi - Math.round(midi)) * 100.0;
    }

    private static String noteName(double freq) {
        String[] names = {"C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"};
        int midi = (int) Math.round(69 + 12 * (Math.log(freq / 440.0) / Math.log(2)));
        return names[((midi % 12) + 12) % 12] + (midi / 12 - 1);
    }

    private static double median(List<Double> values) {
        List<Double> copy = new ArrayList<>(values);
        Collections.sort(copy);
        int mid = copy.size() / 2;
        return copy.size() % 2 == 1 ? copy.get(mid) : (copy.get(mid - 1) + copy.get(mid)) / 2;
    }
}
