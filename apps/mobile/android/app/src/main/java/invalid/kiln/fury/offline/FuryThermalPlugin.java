package invalid.kiln.fury.offline;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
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

@CapacitorPlugin(name = "FuryThermal")
public final class FuryThermalPlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private volatile boolean destroyed;
    private boolean resumed;
    private boolean wanted;
    private volatile Saver active;
    private Runnable release;
    private boolean saving;
    private String state;
    private long sequence;

    private JSObject snapshot() {
        return new JSObject().put("sequence", sequence)
            .put("state", state == null ? "unknown" : state).put("saving", saving);
    }

    @PluginMethod
    public void start(PluginCall call) {
        main.post(() -> {
            wanted = true;
            if (!destroyed && !resumed) saving = readSaving(findPower());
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

    private PowerManager findPower() {
        try {
            return getContext().getSystemService(PowerManager.class);
        } catch (RuntimeException failure) {
            Log.w("FuryThermal", "Power service unavailable", failure);
            return null;
        }
    }

    private boolean readSaving(PowerManager power) {
        if (power == null) return false;
        try {
            return power.isPowerSaveMode();
        } catch (RuntimeException failure) {
            Log.w("FuryThermal", "Battery Saver status unavailable", failure);
            return saving;
        }
    }

    private void attach() {
        if (destroyed || !resumed || !wanted) return;
        if (active == null) active = new Saver();
        if (active.power == null) observe(active);
        sample();
    }

    private void observe(Saver owner) {
        PowerManager power = findPower();
        if (power == null) return;
        owner.power = power;
        owner.open(getContext(), this::sample);
        if (Build.VERSION.SDK_INT < 29) return;
        try {
            release = Monitor.listen(power, this::sample);
        } catch (RuntimeException failure) {
            Log.w("FuryThermal", "Thermal observation unavailable", failure);
        }
    }

    private void detach() {
        Saver previous = active;
        active = null;
        state = null;
        saving = false;
        if (previous != null) previous.close(getContext());
        if (release == null) return;
        Runnable stop = release;
        release = null;
        try {
            stop.run();
        } catch (RuntimeException failure) {
            Log.w("FuryThermal", "Thermal listener release unavailable", failure);
        }
    }

    // Both notifications can wait behind a newer reading on the main queue.
    private void sample() {
        Saver owner = active;
        if (owner == null) return;
        PowerManager power = owner.power;
        boolean nextSaving = readSaving(power);
        String next = Build.VERSION.SDK_INT >= 29 && release != null ? Monitor.read(power) : "unknown";
        if (next.equals(state) && nextSaving == saving) return;
        state = next;
        saving = nextSaving;
        sequence++;
        JSObject reading = snapshot();
        execute(() -> {
            if (!destroyed && active == owner) notifyListeners("thermalChange", reading);
        });
    }

    private static final class Saver extends BroadcastReceiver {
        private PowerManager power;
        private Runnable refresh;

        void open(Context context, Runnable update) {
            try {
                // This protected system broadcast goes only to registered receivers.
                context.registerReceiver(this, new IntentFilter(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED));
                refresh = update;
            } catch (RuntimeException failure) {
                Log.w("FuryThermal", "Battery Saver observation unavailable", failure);
            }
        }

        @Override
        public void onReceive(Context context, Intent intent) {
            if (refresh != null && PowerManager.ACTION_POWER_SAVE_MODE_CHANGED.equals(intent.getAction()))
                refresh.run();
        }

        void close(Context context) {
            if (refresh == null) return;
            refresh = null;
            try {
                context.unregisterReceiver(this);
            } catch (RuntimeException failure) {
                Log.w("FuryThermal", "Battery Saver release unavailable", failure);
            }
        }
    }

    // Keep the listener interface out of classes loaded on Android 8 and 9.
    @RequiresApi(29)
    private static final class Monitor implements PowerManager.OnThermalStatusChangedListener {
        private final PowerManager power;
        private Runnable receive;

        private Monitor(PowerManager power) {
            this.power = power;
        }

        static Runnable listen(PowerManager power, Runnable receive) {
            Monitor monitor = new Monitor(power);
            power.addThermalStatusListener(monitor);
            monitor.receive = receive;
            return monitor::close;
        }

        private void close() {
            receive = null;
            power.removeThermalStatusListener(this);
        }

        @Override
        public void onThermalStatusChanged(int status) {
            if (receive != null) receive.run();
        }

        static String read(PowerManager power) {
            try {
                return switch (power.getCurrentThermalStatus()) {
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
                return "unknown";
            }
        }
    }
}
