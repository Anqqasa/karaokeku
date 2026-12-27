package com.anqqasa.karaokeku;

/**
 * Deteksi nada vokal dengan algoritma YIN (difference function +
 * cumulative mean normalized difference), rentang vokal manusia
 * 65–1050 Hz. Mengembalikan frekuensi dan kejelasan (clarity) supaya
 * musik latar yang ramai tidak mudah dianggap nyanyian.
 */
public final class Pitch {
    public static final class Result {
        public final double freq;
        public final double clarity; // 0..1, makin tinggi makin mirip nada murni
        Result(double f, double c) { freq = f; clarity = c; }
    }
    public static final Result NONE = new Result(0, 0);

    private Pitch() { }

    public static Result detect(short[] buf, int n, int sampleRate) {
        int minLag = Math.max(2, sampleRate / 1050);
        int maxLag = Math.min(sampleRate / 65, n / 2);
        if (maxLag <= minLag + 2) return NONE;
        double[] diff = new double[maxLag + 1];
        for (int lag = 1; lag <= maxLag; lag++) {
            double sum = 0;
            int limit = n - lag;
            for (int i = 0; i < limit; i++) {
                double d = (buf[i] - buf[i + lag]) / 32768.0;
                sum += d * d;
            }
            diff[lag] = sum;
        }
        // Cumulative mean normalized difference (inti YIN).
        double[] cmnd = new double[maxLag + 1];
        cmnd[0] = 1;
        double running = 0;
        for (int lag = 1; lag <= maxLag; lag++) {
            running += diff[lag];
            cmnd[lag] = running == 0 ? 1 : diff[lag] * lag / running;
        }
        // Cari lembah pertama di bawah ambang, lalu turun ke minimum lokalnya.
        // Ini yang menolak nada oktaf keliru (lag kelipatan).
        final double threshold = 0.12;
        int lag = -1;
        for (int l = minLag; l <= maxLag; l++) {
            if (cmnd[l] < threshold) {
                while (l + 1 <= maxLag && cmnd[l + 1] < cmnd[l]) l++;
                lag = l;
                break;
            }
        }
        if (lag < 0) {
            // Tidak ada lembah meyakinkan: ambil minimum global bila cukup jelas.
            double best = 1;
            for (int l = minLag; l <= maxLag; l++) {
                if (cmnd[l] < best) { best = cmnd[l]; lag = l; }
            }
            if (lag < 0 || best > 0.28) return NONE;
        }
        // Interpolasi parabolik untuk ketepatan di bawah satu sampel.
        double shift = 0;
        if (lag > 1 && lag < maxLag) {
            double a = cmnd[lag - 1], b = cmnd[lag], c = cmnd[lag + 1];
            double denom = a - 2 * b + c;
            if (denom != 0) shift = 0.5 * (a - c) / denom;
            if (shift > 1) shift = 1; else if (shift < -1) shift = -1;
        }
        double freq = sampleRate / (lag + shift);
        if (freq < 60 || freq > 1100) return NONE;
        double clarity = Math.max(0, Math.min(1, 1 - cmnd[lag]));
        return new Result(freq, clarity);
    }
}
