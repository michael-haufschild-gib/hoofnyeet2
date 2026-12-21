package invalid.kiln.fury.offline;

import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;
import androidx.annotation.RequiresApi;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.function.Consumer;

@CapacitorPlugin(name = "FuryThermal")
public final class FuryThermalPlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private volatile boolean destroyed;
    private boolean resumed;
    private boolean wanted;
    private Runnable release;
    private String state;
    private long sequence;

    private JSObject snapshot() {
        return new JSObject().put("sequence", sequence).put("state", state == null ? "unknown" : state);
    }

    @PluginMethod
    public void start(PluginCall call) {
        main.post(() -> {
            wanted = true;
            attach();
            call.resolve(snapshot());
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        main.post(() -> {
            wanted = false;
            detach();
            call.resolve();
        });
    }

    @Override
    protected void handleOnResume() {
        resumed = true;
        attach();
    }

    @Override
    protected void handleOnPause() {
        resumed = false;
        detach();
    }

    @Override
    protected void handleOnDestroy() {
        destroyed = true;
        detach();
    }

    private void attach() {
        if (destroyed || !resumed || !wanted || release != null || Build.VERSION.SDK_INT < 29) return;
        try {
            PowerManager power = getContext().getSystemService(PowerManager.class);
            if (power != null) release = Monitor.listen(power, this::report);
        } catch (RuntimeException failure) {
            Log.w("FuryThermal", "Thermal observation unavailable", failure);
        }
        if (release == null) report("unknown");
    }

    private void detach() {
        state = null;
        if (release == null) return;
        Runnable stop = release;
        release = null;
        try {
            stop.run();
        } catch (RuntimeException failure) {
            Log.w("FuryThermal", "Thermal listener release unavailable", failure);
        }
    }

    private void report(String next) {
        if (next.equals(state)) return;
        state = next;
        sequence++;
        JSObject reading = snapshot();
        execute(() -> {
            if (!destroyed) notifyListeners("thermalChange", reading);
        });
    }

    // Keep the listener interface out of classes loaded on Android 8 and 9.
    @RequiresApi(29)
    private static final class Monitor implements PowerManager.OnThermalStatusChangedListener {
        private final PowerManager power;
        private Consumer<String> receive;

        private Monitor(PowerManager power, Consumer<String> receive) {
            this.power = power;
            this.receive = receive;
        }

        static Runnable listen(PowerManager power, Consumer<String> receive) {
            Monitor monitor = new Monitor(power, receive);
            try {
                power.addThermalStatusListener(monitor);
            } catch (RuntimeException failure) {
                monitor.receive = null;
                throw failure;
            }
            monitor.sample();
            return monitor::close;
        }

        private void close() {
            receive = null;
            power.removeThermalStatusListener(this);
        }

        @Override
        public void onThermalStatusChanged(int status) {
            // Callbacks are queued on main and can refer to an earlier state.
            if (receive != null) sample();
        }

        private void sample() {
            String value;
            try {
                value = switch (power.getCurrentThermalStatus()) {
                    case PowerManager.THERMAL_STATUS_NONE -> "nominal";
                    case PowerManager.THERMAL_STATUS_LIGHT -> "fair";
                    case PowerManager.THERMAL_STATUS_MODERATE -> "moderate";
                    case PowerManager.THERMAL_STATUS_SEVERE -> "serious";
                    case PowerManager.THERMAL_STATUS_CRITICAL,
                         PowerManager.THERMAL_STATUS_EMERGENCY,
                         PowerManager.THERMAL_STATUS_SHUTDOWN -> "critical";
                    default -> "unknown";
                };
            } catch (RuntimeException failure) {
                Log.w("FuryThermal", "Thermal status unavailable", failure);
                value = "unknown";
            }
            receive.accept(value);
        }
    }
}
