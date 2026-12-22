package invalid.kiln.refresh;

/** Single-use window preference. The only starting state we own is no preference. */
final class Trial {
    static final int SAMPLES = 49;
    private boolean spent;
    private float owned;

    static float alternative(float mode, float reported, float[] alternatives, float[] supported) {
        if (mode != reported) return 0;
        if (!(near(mode, 90) || near(mode, 120) || near(mode, 144) || near(mode, 165))) return 0;
        float candidate = 0;
        for (float rate : alternatives) {
            if (!near(rate, 60)) continue;
            if (candidate != 0) return 0;
            candidate = rate;
        }
        for (float rate : supported) if (rate == candidate) return candidate;
        return 0;
    }

    private static boolean near(float rate, int hz) {
        return Math.abs(rate - hz) <= hz * 0.0015f;
    }

    // A matching mean alone can hide alternating late frames. This is an
    // eligibility screen for a short experiment, never a release threshold.
    static boolean stable(double[] times, float hz) {
        if (times.length != SAMPLES || !(hz > 0)) return false;
        double gap = 1000.0 / hz;
        for (int i = 1; i < times.length; i++) {
            if (!(Math.abs(times[i] - times[i - 1] - gap) <= 1.25)) return false;
        }
        return Math.abs(times[SAMPLES - 1] - times[0] - (SAMPLES - 1) * gap) <= 2;
    }

    boolean uncontested(int modeId, float preference) {
        return modeId == 0 && preference == owned;
    }

    boolean begin(boolean request, int modeId, float preference, float candidate) {
        if (spent || !uncontested(modeId, preference) || !near(candidate, 60)) return false;
        spent = true;
        if (request) owned = candidate;
        return true;
    }

    boolean restore(float current) {
        boolean ours = owned != 0 && current == owned;
        spent = true;
        owned = 0;
        return ours;
    }
}
