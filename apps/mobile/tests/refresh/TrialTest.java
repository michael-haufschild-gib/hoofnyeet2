package invalid.kiln.refresh;

/** Synthetic policy tests only. No phone measurements. */
public final class TrialTest {
    private static void check(boolean value, String reason) {
        if (!value) throw new AssertionError(reason);
    }

    private static double[] times(double hz) {
        double[] samples = new double[Trial.SAMPLES];
        for (int i = 0; i < samples.length; i++) samples[i] = Math.round(i * 1000 / hz);
        return samples;
    }

    public static void main(String[] args) {
        float[] advertised = { 59.94f, 120 };
        float[] supported = { 90, 59.94f, 60, 120, 144, 165 };
        float rate = Trial.alternative(90, 90, advertised, supported);
        check(rate == 59.94f, "use the exact advertised float");
        check(Trial.alternative(120, 120, new float[]{60}, supported) == 60, "120 control");
        check(Trial.alternative(119.88f, 119.88f, advertised, supported) == rate, "fractional mode");
        check(Trial.alternative(90, 90, new float[]{120}, supported) == 0, "no seamless 60");
        check(Trial.alternative(144, 144, new float[]{60}, supported) == 60, "144 arm");
        check(Trial.alternative(165, 165, advertised, supported) == rate, "165 arm");
        check(Trial.alternative(144, 72, advertised, supported) == 0, "already capped at 72");
        check(Trial.alternative(144, 144, new float[]{120}, supported) == 0, "144 has no seamless 60");
        check(Trial.alternative(165, 165, new float[]{60, rate}, supported) == 0, "two alternatives");
        check(Trial.alternative(150, 150, advertised, supported) == 0, "outside lab cohort");
        check(Trial.alternative(90, 90, supported, supported) == 0, "ambiguous");
        check(Trial.alternative(90, 90, advertised, new float[]{60}) == 0, "unsupported");
        check(Trial.alternative(90, 60, advertised, supported) == 0, "already capped");
        check(Trial.alternative(60, 60, advertised, supported) == 0, "already 60");
        for (int hz : new int[]{60, 90, 120, 144, 165})
            check(Trial.stable(times(hz), hz), "rounded samples at " + hz);
        check(!Trial.stable(times(60), 90), "callbacks and mode disagree");
        check(!Trial.stable(times(87), 90), "drift");
        check(!Trial.stable(times(72), 144), "game draws are not display callbacks");
        check(!Trial.stable(times(82.5), 165), "fractional game draws are not callbacks");
        check(!Trial.stable(times(144), 165), "six and seven ms intervals need a full span");
        double[] lumpy = times(90);
        lumpy[10] += 6;
        check(!Trial.stable(lumpy, 90), "a matching mean hides a missed callback");

        Trial control = new Trial();
        check(control.begin(false, 0, 0, rate) && !control.restore(rate), "off never writes");
        Trial interrupted = new Trial();
        check(!interrupted.restore(0) && !interrupted.begin(true, 0, 0, rate), "late start");
        Trial hint = new Trial();
        check(!hint.begin(true, 7, 0, rate) && !hint.begin(true, 0, 90, rate), "prior owner");
        check(hint.begin(true, 0, 0, rate) && hint.uncontested(0, rate), "took own vote");
        check(!hint.begin(true, 0, rate, rate), "no oscillation");
        check(hint.restore(rate) && !hint.restore(rate), "retire exactly once");
        Trial replaced = new Trial();
        check(replaced.begin(true, 0, 0, rate) && !replaced.restore(60), "keep replacement");
        System.out.println("Refresh policy fixtures passed");
    }
}
