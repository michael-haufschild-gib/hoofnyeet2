package invalid.kiln.refresh;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.view.Choreographer;
import android.view.Display;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewTreeObserver;
import android.view.Window;
import android.view.WindowManager.LayoutParams;
import android.webkit.WebView;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;

/** Separate test APK. No game handles, injected controls, navigation or persistence. */
public final class RefreshProbe extends Instrumentation implements
        View.OnAttachStateChangeListener, ViewTreeObserver.OnWindowFocusChangeListener,
        Choreographer.FrameCallback {
    private static final String GAME = "invalid.kiln.fury.offline";
    // Keep a reference to the original live Pause button. Pause, defeat and
    // the tray replace it. Read only frame timestamps, never game state.
    private static final String READ = """
        (() => {
          const pad = document.querySelector('.fury-arena button.fury-pause[aria-label="Pause"]');
          if (location.origin !== 'https://localhost' || document.hidden || !pad ||
              !document.querySelector('.fury-arena canvas') ||
              document.querySelector('dialog[open],.fury-finish-board')) return false;
          const key = Symbol.for('invalid.kiln.refresh');
          if (!document[key]) {
            if (!INITIAL) return false;
            document[key] = { pad, times: [] };
            setTimeout(() => { delete document[key]; }, 9000);
          }
          const probe = document[key];
          if (probe.pad !== pad) return false;
          if (START) {
            const times = probe.times = [];
            requestAnimationFrame(function frame(t) {
              if (!pad.isConnected || document.hidden) return;
              times.push(t);
              if (times.length < LIMIT) requestAnimationFrame(frame);
            });
          }
          return probe.times;
        })()
        """.replace("LIMIT", Integer.toString(Trial.SAMPLES));

    private final Handler ui = new Handler(Looper.getMainLooper());
    private final Bundle report = new Bundle();
    private final Trial trial = new Trial();
    private final double[] frames = new double[Trial.SAMPLES];
    private Activity owner;
    private Window window;
    private WebView web;
    private ViewTreeObserver focus;
    private PowerManager power;
    private Display.Mode source, sampling;
    private int rotation, n, lastMode, switches;
    private float candidate;
    private long nextSample;
    private boolean request, applied, done;

    @Override public void onCreate(Bundle args) {
        super.onCreate(args);
        String arm = args == null ? null : args.getString("arm");
        request = "request".equals(arm);
        if ((!request && !"control".equals(arm)) || Build.VERSION.SDK_INT < 31
                || !GAME.equals(getTargetContext().getPackageName())) {
            stop("invalid arm, API or target");
            return;
        }
        report.putString("arm", arm);
        start();
    }

    @Override public void onStart() {
        Activity activity = startActivitySync(new Intent(Intent.ACTION_MAIN)
            .addCategory(Intent.CATEGORY_LAUNCHER).setClassName(GAME, GAME + ".MainActivity")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        runOnMainSync(() -> open(activity));
    }

    private WebView player(View v) {
        if (v instanceof WebView w) return w;
        if (v instanceof ViewGroup group) {
            for (int i = 0; i < group.getChildCount(); i++) {
                WebView child = player(group.getChildAt(i));
                if (child != null) return child;
            }
        }
        return null;
    }

    private void open(Activity activity) {
        owner = activity;
        window = owner.getWindow();
        web = player(window.getDecorView());
        power = owner.getSystemService(PowerManager.class);
        if (web == null || power == null) {
            stop("missing player or power service");
            return;
        }
        web.addOnAttachStateChangeListener(this);
        focus = web.getViewTreeObserver();
        focus.addOnWindowFocusChangeListener(this);
        ui.postDelayed(() -> stop("timeout"), 90_000);
        ui.postDelayed(this::poll, 750);
    }

    private Display eligible() {
        Display display = web.getDisplay();
        LayoutParams p = window.getAttributes();
        if (display == null || !display.isValid() || display.getDisplayId() != Display.DEFAULT_DISPLAY
                || display.getState() != Display.STATE_ON || owner.getWindow() != window
                || owner.isFinishing() || owner.isDestroyed() || owner.isInMultiWindowMode()
                || !owner.hasWindowFocus() || !web.isShown() || !web.isAttachedToWindow()
                || power.isPowerSaveMode() || power.getCurrentThermalStatus() != PowerManager.THERMAL_STATUS_NONE
                || !trial.uncontested(p.preferredDisplayModeId, p.preferredRefreshRate)) return null;
        if (Build.VERSION.SDK_INT >= 36 && display.hasArrSupport()) return null;
        Display.Mode mode = display.getMode();
        if (source != null && (rotation != display.getRotation() || !sameSize(mode, source)
                || (!applied && !source.equals(mode)))) return null;
        if (applied && mode.getModeId() != lastMode) {
            lastMode = mode.getModeId();
            report.putInt("observedChanges", ++switches);
        }
        if (sampling != null && !sampling.equals(mode)) return null;
        return display;
    }

    private static boolean sameSize(Display.Mode a, Display.Mode b) {
        return a.getPhysicalWidth() == b.getPhysicalWidth()
            && a.getPhysicalHeight() == b.getPhysicalHeight();
    }

    private float choose(Display display) {
        Display.Mode active = display.getMode();
        if (!source.equals(active)) return 0;
        float rate = Trial.alternative(active.getRefreshRate(), display.getRefreshRate(),
            active.getAlternativeRefreshRates(), display.getSupportedRefreshRates());
        boolean found = false;
        for (Display.Mode mode : display.getSupportedModes()) {
            if (!sameSize(mode, source)) return 0;
            if (mode.getRefreshRate() == rate) found = true;
        }
        return found && source.equals(display.getMode()) ? rate : 0;
    }

    private void poll() {
        if (done) return;
        try {
            String url = web.getUrl();
            if (source == null && (url == null || "about:blank".equals(url)
                    || !owner.hasWindowFocus() || !web.isShown())) {
                ui.postDelayed(this::poll, 250);
                return;
            }
            boolean local = "https://localhost".equals(url) || "https://localhost/".equals(url);
            if (!local || eligible() == null) {
                stop("ineligible device or interruption");
                return;
            }
            boolean begin = source != null && sampling == null &&
                SystemClock.uptimeMillis() >= nextSample;
            String script = READ.replace("INITIAL", Boolean.toString(source == null))
                .replace("START", Boolean.toString(begin));
            web.evaluateJavascript(script, value -> receive(begin, value));
        } catch (RuntimeException failure) {
            stop("probe failed: " + failure.getClass().getSimpleName());
        }
    }

    private void receive(boolean begin, String value) {
        if (done) return;
        try {
            if ("false".equals(value)) {
                if (source != null) stop("left the arena");
            } else {
                Display display = eligible();
                if (display == null) {
                    stop("display or owner changed");
                    return;
                }
                JSONArray samples = new JSONArray(value);
                if (source == null) {
                    source = display.getMode();
                    rotation = display.getRotation();
                    candidate = choose(display);
                    ui.postDelayed(() -> stop("sampling timeout"), 8000);
                    if (candidate == 0) stop("no unambiguous seamless alternative");
                    nextSample = SystemClock.uptimeMillis() + 1500;
                } else if (begin) {
                    n = 0;
                    sampling = display.getMode();
                    Choreographer.getInstance().postFrameCallback(this);
                } else if (sampling != null && n == frames.length && samples.length() == n) {
                    double[] raf = new double[n];
                    for (int i = 0; i < n; i++) raf[i] = samples.getDouble(i);
                    complete(display, raf);
                }
            }
            if (!done) ui.postDelayed(this::poll, 160);
        } catch (RuntimeException | JSONException failure) {
            stop("reading failed: " + failure.getClass().getSimpleName());
        }
    }

    @Override public void doFrame(long stamp) {
        if (done) return;
        frames[n++] = stamp / 1_000_000.0;
        if (n < frames.length) Choreographer.getInstance().postFrameCallback(this);
    }

    private static String describe(double[] ms, float rate) {
        double hz = 1000.0 * (ms.length - 1) / (ms[ms.length - 1] - ms[0]);
        return String.format(Locale.ROOT, "%.3f Hz (stable at mode: %b)", hz, Trial.stable(ms, rate));
    }

    private void complete(Display display, double[] raf) {
        float rate = sampling.getRefreshRate();
        report.putString(applied ? "after" : "before", "id=" + sampling.getModeId()
            + " " + sampling.getPhysicalWidth() + "x" + sampling.getPhysicalHeight()
            + " mode=" + rate + " app=" + display.getRefreshRate()
            + " native=" + describe(frames, rate) + " WebView=" + describe(raf, rate));
        boolean aligned = rate == display.getRefreshRate()
            && Trial.stable(frames, rate) && Trial.stable(raf, rate);
        if (applied) {
            report.putString("observed", rate == candidate ? "target reported"
                : source.equals(sampling) ? "unchanged" : "other mode");
            stop(aligned && switches <= (request ? 1 : 0) ? "complete" : "inconclusive");
            return;
        }
        LayoutParams p = window.getAttributes();
        if (!aligned || choose(display) != candidate
                || !trial.begin(request, p.preferredDisplayModeId, p.preferredRefreshRate, candidate)) {
            stop("unstable baseline or existing preference");
            return;
        }
        sampling = null;
        applied = true;
        lastMode = source.getModeId();
        report.putInt("observedChanges", 0);
        report.putFloat("advertisedHz", candidate);
        if (request) {
            p.preferredRefreshRate = candidate;
            window.setAttributes(p);
        }
        nextSample = SystemClock.uptimeMillis() + 1500;
    }

    private void stop(String reason) {
        if (done) return;
        done = true;
        ui.removeCallbacksAndMessages(null);
        Choreographer.getInstance().removeFrameCallback(this);
        if (web != null) web.removeOnAttachStateChangeListener(this);
        if (focus != null && focus.isAlive()) focus.removeOnWindowFocusChangeListener(this);
        try {
            if (request && applied) {
                LayoutParams p = window.getAttributes();
                if (trial.restore(p.preferredRefreshRate)) {
                    p.preferredRefreshRate = 0;
                    window.setAttributes(p);
                    report.putString("cleanup", "restored");
                } else report.putString("cleanup", "another preference preserved");
            }
            report.putString("result", reason);
        } catch (RuntimeException e) {
            report.putString("result", "restore failed: " + e.getClass().getSimpleName());
        }
        ui.post(() -> finish("complete".equals(report.getString("result"))
                ? Activity.RESULT_OK : Activity.RESULT_CANCELED, report));
    }

    @Override public void callActivityOnPause(Activity a) {
        if (a == owner) stop("paused");
        super.callActivityOnPause(a);
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        if (!focused) stop("focus lost");
    }

    @Override public void onViewDetachedFromWindow(View view) { stop("retired"); }
    @Override public void onViewAttachedToWindow(View view) {}
}
