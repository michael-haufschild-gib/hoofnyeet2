package invalid.kiln.fury.offline;

import android.content.Context;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.util.Log;
import android.view.HapticFeedbackConstants;
import android.view.View;
import androidx.annotation.RequiresApi;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "FuryHaptics")
public final class FuryHapticsPlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private volatile boolean supported;
    private volatile boolean resumed;
    private volatile long generation;

    @RequiresApi(31)
    private static final class Motors {
        static Vibrator primary(Context context) {
            VibratorManager manager = context.getSystemService(VibratorManager.class);
            return manager == null ? null : manager.getDefaultVibrator();
        }
    }

    @PluginMethod
    public void available(PluginCall call) {
        try {
            Vibrator motor = Build.VERSION.SDK_INT >= 31
                ? Motors.primary(getContext()) : getContext().getSystemService(Vibrator.class);
            supported = motor != null && motor.hasVibrator();
        } catch (RuntimeException failure) {
            supported = false;
            Log.w("FuryHaptics", "Motor unavailable", failure);
        }
        call.resolve(new JSObject().put("supported", supported));
    }

    @Override
    protected void handleOnResume() {
        resumed = true;
    }

    @Override
    protected void handleOnPause() {
        resumed = false;
        generation++;
    }

    @Override
    protected void handleOnDestroy() {
        resumed = false;
        generation++;
    }

    private static int feedback(String style) {
        if ("HEAVY".equals(style)) return HapticFeedbackConstants.LONG_PRESS;
        if ("MEDIUM".equals(style)) return HapticFeedbackConstants.CONTEXT_CLICK;
        return HapticFeedbackConstants.KEYBOARD_TAP;
    }

    @PluginMethod
    public void impact(PluginCall call) {
        final long current = generation;
        if (!supported || !resumed) {
            call.resolve();
            return;
        }
        final int kind = feedback(call.getString("style"));
        main.post(() -> {
            if (supported && resumed && current == generation) {
                try {
                    View view = getBridge().getWebView();
                    // The view honors system touch feedback settings. Never fall back to a raw vibration.
                    if (view != null && view.isShown() && view.hasWindowFocus()) view.performHapticFeedback(kind);
                } catch (RuntimeException unavailable) {
                    supported = false;
                    call.reject("Touch feedback unavailable.", unavailable);
                    return;
                }
            }
            call.resolve();
        });
    }
}
