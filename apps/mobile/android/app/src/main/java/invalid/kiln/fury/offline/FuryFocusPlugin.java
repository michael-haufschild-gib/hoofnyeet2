package invalid.kiln.fury.offline;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import invalid.kiln.fury.offline.FuryFocusState.Change;

@CapacitorPlugin(name = "FuryFocus")
public final class FuryFocusPlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private final FuryFocusState focus = new FuryFocusState();
    private Session session;
    private boolean resumed;
    private volatile boolean destroyed;

    private JSObject snapshot() {
        return new JSObject()
            .put("sequence", focus.sequence())
            .put("state", focus.state())
            .put("interruptedAt", focus.interruptedAt());
    }

    private void publish(boolean changed) {
        if (!changed || destroyed) return;
        // Read state on main, then notify on the queue that owns Capacitor's listener list.
        JSObject value = snapshot();
        execute(() -> {
            if (!destroyed) notifyListeners("focusChange", value);
        });
    }

    @PluginMethod
    public void getState(PluginCall call) {
        main.post(() -> call.resolve(snapshot()));
    }

    @PluginMethod
    public void acquire(PluginCall call) {
        long ticket = focus.ticket();
        main.post(() -> {
            if (!destroyed) {
                boolean active = resumed && !getActivity().isFinishing() && getActivity().hasWindowFocus();
                publish(focus.acquire(ticket, active, this::open, this::close));
            }
            call.resolve(snapshot());
        });
    }

    @PluginMethod
    public void abandon(PluginCall call) {
        focus.cancelPending();
        main.post(() -> {
            publish(focus.abandon(this::close));
            call.resolve(snapshot());
        });
    }

    @Override
    protected void handleOnResume() {
        resumed = true;
    }

    @Override
    protected void handleOnPause() {
        resumed = false;
        publish(focus.pause(this::close));
    }

    @Override
    protected void handleOnDestroy() {
        destroyed = true;
        focus.cancelPending();
        focus.abandon(this::close);
    }

    private boolean open(long id) {
        try {
            AudioManager audio = getContext().getSystemService(AudioManager.class);
            // Before Web Audio starts, a busy music stream may belong to another player.
            if (audio == null || audio.getMode() != AudioManager.MODE_NORMAL || audio.isMusicActive()) {
                return false;
            }
            session = new Session(audio, id);
            if (session.start()) return true;
        } catch (RuntimeException failure) {
            Log.w("FuryFocus", "Audio focus unavailable", failure);
        }
        close();
        return false;
    }

    private void close() {
        Session previous = session;
        session = null;
        if (previous != null) previous.stop();
    }

    // Each callback belongs to one request. Queued callbacks from a retired
    // request cannot interrupt a new one, even if the same headset reconnects.
    private final class Session extends BroadcastReceiver implements AudioManager.OnAudioFocusChangeListener {
        private final AudioManager audio;
        private final long id;
        private final AudioFocusRequest request;
        private boolean registered;

        Session(AudioManager audio, long id) {
            this.audio = audio;
            this.id = id;
            AudioAttributes attributes = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_GAME)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build();
            request = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(attributes)
                .setOnAudioFocusChangeListener(this, main)
                .setAcceptsDelayedFocusGain(false)
                .build();
        }

        boolean start() {
            // Protected system-only broadcast covering both wired and Bluetooth
            // handoff to speakers. Unused devices can disconnect without a pause.
            getContext().registerReceiver(this, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY));
            registered = true;
            return audio.requestAudioFocus(request) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        }

        void stop() {
            if (!registered) return;
            registered = false;
            try {
                getContext().unregisterReceiver(this);
            } catch (IllegalArgumentException failure) {
                Log.w("FuryFocus", "Route observer already detached", failure);
            }
            try {
                audio.abandonAudioFocusRequest(request);
            } catch (RuntimeException failure) {
                Log.w("FuryFocus", "Audio focus release unavailable", failure);
            }
        }

        @Override
        public void onReceive(Context context, Intent intent) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) {
                publish(focus.signal(id, Change.ROUTE, FuryFocusPlugin.this::close));
            }
        }

        @Override
        public void onAudioFocusChange(int value) {
            Change change = switch (value) {
                case AudioManager.AUDIOFOCUS_GAIN -> Change.GAIN;
                // Android normally ducks automatically. Only an explicit loss reaches here.
                case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT,
                    AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> Change.INTERRUPTION;
                default -> Change.LOSS;
            };
            publish(focus.signal(id, change, FuryFocusPlugin.this::close));
        }
    }
}
