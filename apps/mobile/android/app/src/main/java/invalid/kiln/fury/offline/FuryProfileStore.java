package invalid.kiln.fury.offline;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.BasicFileAttributes;
import java.nio.file.attribute.PosixFilePermissions;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/** All instances for an application share the same serialization point, including WebView replacements. */
final class FuryProfileStore {
    private static final String GAME = "hoof-and-yeet:fury";
    private static final String BOOT = "kiln:boot";
    private static final String LEGACY = GAME + ":v1";
    private static final String KEYS = GAME + ":keyboard";
    private static final String VIBRATION = GAME + ":vibration";
    private static final long MAX_REVISION = 9007199254740991L;
    private static final Map<Path, String> leases = new HashMap<>();

    interface Settings {
        byte[] read(String key) throws IOException;
        void write(String key, byte[] bytes) throws IOException;
    }

    interface Replace {
        void write(Path path, byte[] bytes) throws IOException;
    }

    static final class Entry {
        final String key;
        final long revision;
        final String text;
        final boolean blocked;
        private final byte[] raw;

        Entry(String key, long revision, String text, boolean blocked, byte[] raw) {
            this.key = key;
            this.revision = revision;
            this.text = text;
            this.blocked = blocked;
            this.raw = raw;
        }

        Object wireText(Object jsonNull) {
            return text == null ? jsonNull : text;
        }
    }

    static final class Snapshot {
        final String generation = UUID.randomUUID().toString();
        final List<Entry> records = new ArrayList<>();
    }

    private final Path home;
    private final Settings settings;
    private final Replace replacement;
    private final Map<String, Entry> known = new HashMap<>();
    private final Map<String, byte[]> uncertain = new HashMap<>();
    private String generation;

    FuryProfileStore(Path home, Settings settings) {
        this(home, settings, FuryProfileStore::replace);
    }

    FuryProfileStore(Path home, Settings settings, Replace replacement) {
        this.home = home.toAbsolutePath().normalize();
        this.settings = settings;
        this.replacement = replacement;
    }

    private Path file(String key) throws IOException {
        switch (key) {
            case GAME: return home.resolve("progress.kv");
            case BOOT: return home.resolve("boot.kv");
            case LEGACY: return home.resolve("legacy.kv");
            default: throw new IOException("Invalid record");
        }
    }

    // encodeSave writes the version first. Payload decoding and migration belong to the game.
    private static boolean supported(String key, String text, boolean writing) {
        if (text == null) return key.equals(KEYS);
        int current = key.equals(GAME) ? 20 : key.equals(KEYS) ? 2 : 1;
        if (!text.endsWith("}}")) return false;
        for (int version = current; version > 0; version--) {
            if (text.startsWith("{\"version\":" + version + ",\"data\":{")) return true;
            if (writing) break;
        }
        return false;
    }

    static long revision(Object value) {
        if (!(value instanceof Number)) return 0;
        double n = ((Number) value).doubleValue();
        return n > 0 && n <= MAX_REVISION && n == (long) n ? (long) n : 0;
    }

    private static byte[] digest(byte[] data) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(data);
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    // Include the key and revision in the checksum. A deleted preference keeps its revision.
    private static byte[] encode(String key, long revision, String text) {
        String body = "HY1\n" + key + "\n" + revision + "\n" + (text == null ? "" : text);
        byte[] data = body.getBytes(StandardCharsets.UTF_8);
        return ByteBuffer.allocate(data.length + 32).put(digest(data)).put(data).array();
    }

    private static Entry decode(String key, byte[] raw) throws IOException {
        if (raw == null) return new Entry(key, 0, null, false, null);
        if (key.equals(LEGACY)) {
            String text = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(raw)).toString();
            return new Entry(key, 0, text, false, raw);
        }
        if (raw.length <= 32) throw new IOException("Incomplete record");
        byte[] body = Arrays.copyOfRange(raw, 32, raw.length);
        if (!Arrays.equals(Arrays.copyOf(raw, 32), digest(body))) throw new IOException("Damaged record");
        String[] parts = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(body)).toString().split("\n", 4);
        if (parts.length != 4 || !"HY1".equals(parts[0]) || !key.equals(parts[1])) {
            throw new IOException("Unknown record");
        }
        long revision;
        try {
            revision = Long.parseLong(parts[2]);
        } catch (NumberFormatException error) {
            throw new IOException("Invalid revision");
        }
        if (revision <= 0 || revision > MAX_REVISION) throw new IOException("Invalid revision");
        String text = parts[3].isEmpty() ? null : parts[3];
        return new Entry(key, revision, text, !supported(key, text, false), raw);
    }

    private static byte[] read(Path path) throws IOException {
        BasicFileAttributes info;
        try {
            info = Files.readAttributes(path, BasicFileAttributes.class, LinkOption.NOFOLLOW_LINKS);
        } catch (NoSuchFileException empty) {
            return null;
        }
        Object links = Files.getAttribute(path, "unix:nlink", LinkOption.NOFOLLOW_LINKS);
        if (!info.isRegularFile() || !(links instanceof Number) || ((Number) links).longValue() != 1) {
            throw new IOException("Unsafe record");
        }
        return Files.readAllBytes(path);
    }

    private static Path backup(Path path) {
        return path.resolveSibling(path.getFileName() + ".previous");
    }

    private static boolean preference(String key) {
        return key.equals(KEYS) || key.equals(VIBRATION);
    }

    private Entry entry(String key) throws IOException {
        if (preference(key)) {
            try {
                return decode(key, settings.read(key));
            } catch (IOException | RuntimeException badSetting) {
                return new Entry(key, 0, null, true, null);
            }
        }
        Path path = file(key);
        byte[] bytes = read(path);
        if (bytes == null && !key.equals(LEGACY) && read(backup(path)) != null) {
            throw new IOException("Missing current record");
        }
        return decode(key, bytes);
    }

    Snapshot load() throws IOException {
        synchronized (leases) {
            leases.remove(home);
            known.clear();
            uncertain.clear();
            Files.createDirectories(home, PosixFilePermissions.asFileAttribute(
                PosixFilePermissions.fromString("rwx------")));
            if (!Files.isDirectory(home, LinkOption.NOFOLLOW_LINKS)) throw new IOException("Unsafe profile");
            Snapshot loaded = new Snapshot();
            for (String key : new String[]{ GAME, LEGACY, BOOT, KEYS, VIBRATION }) {
                Entry row = entry(key);
                loaded.records.add(row);
                known.put(key, row);
            }
            generation = loaded.generation;
            leases.put(home, generation);
            return loaded;
        }
    }

    static void replace(Path path, byte[] data) throws IOException {
        Path next = path.resolveSibling(UUID.randomUUID() + ".next");
        FileChannel file = FileChannel.open(next,
            EnumSet.of(StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE),
            PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------")));
        try {
            try (FileChannel output = file) {
                ByteBuffer bytes = ByteBuffer.wrap(data);
                while (bytes.hasRemaining()) output.write(bytes);
                output.force(true);
            }
            Files.move(next, path, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(next);
        }
    }

    private void writeFile(Entry old, byte[] raw) throws IOException {
        Path path = file(old.key);
        if (old.raw != null) {
            Path previous = backup(path);
            Entry last = decode(old.key, read(previous));
            if (!Files.isWritable(path) || last.blocked || last.revision > old.revision ||
                (last.raw != null && !Files.isWritable(previous))) throw new IOException("Protected revision");
            replacement.write(previous, old.raw);
            if (!Arrays.equals(read(path), old.raw)) throw new IOException("Record changed");
        }
        replacement.write(path, raw);
    }

    private String store(String key, String text, long revision) throws IOException {
        Entry prior = known.get(key);
        if (prior == null || prior.blocked || key.equals(LEGACY) ||
            revision <= 0 || revision > MAX_REVISION || !supported(key, text, true) ||
            !Files.isDirectory(home, LinkOption.NOFOLLOW_LINKS)) return "blocked";
        Entry old = entry(key);
        byte[] pending = uncertain.get(key);
        if (old.blocked || old.revision > revision ||
            !(Arrays.equals(prior.raw, old.raw) || (pending != null && Arrays.equals(pending, old.raw)))) {
            return "blocked";
        }
        byte[] raw = encode(key, revision, text);
        if (revision == old.revision) {
            if (!Arrays.equals(raw, old.raw)) return "blocked";
            if (pending == null) return "ok";
        }
        // A failed sync may already expose our bytes. Keep that observed revision if a
        // newer retry then fails before writing, but never acknowledge it without a sync.
        known.put(key, old);
        uncertain.put(key, raw);
        if (preference(key)) {
            settings.write(key, raw);
        } else {
            if (revision != old.revision) writeFile(old, raw);
            try (FileChannel directory = FileChannel.open(home, StandardOpenOption.READ)) {
                directory.force(true);
            }
        }
        known.put(key, new Entry(key, revision, text, false, raw));
        uncertain.remove(key);
        return "ok";
    }

    String commit(String token, String key, String text, long revision) {
        synchronized (leases) {
            if (token == null || !token.equals(generation) || !token.equals(leases.get(home))) return "blocked";
            try {
                return store(key, text, revision);
            } catch (IOException | RuntimeException error) {
                String reason = String.valueOf(error.getMessage()).toLowerCase(Locale.ROOT);
                return reason.contains("enospc") || reason.contains("edquot") ||
                    reason.contains("no space left") || reason.contains("disk quota") ? "quota" : "blocked";
            }
        }
    }

    // JSONObject.NULL.equals(null) is true. A missing field must never erase a setting.
    String commitRequest(Object token, Object key, Object text, Object jsonNull, long revision) {
        if (!(token instanceof String) || !(key instanceof String) || text == null ||
            (!(text instanceof String) && text != jsonNull)) return "blocked";
        return commit((String) token, (String) key, text == jsonNull ? null : (String) text, revision);
    }
}
