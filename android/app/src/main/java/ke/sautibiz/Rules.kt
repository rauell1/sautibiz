package ke.sautibiz

import org.json.JSONObject

/* Decisions without any Android in them, so they can be tested on any computer. */

data class Release(val version: String, val code: Int, val url: String, val sha256: String)

/** Reads update.json from a release. Returns null for anything that is not complete and safe to follow. */
fun readRelease(json: String, trusted: String): Release? = runCatching {
    val o = JSONObject(json)
    val release = Release(o.getString("version"), o.getInt("versionCode"), o.getString("url"), o.getString("sha256").lowercase())
    release.takeIf {
        it.code == codeOf(it.version) && Regex("[0-9a-f]{64}").matches(it.sha256) && it.url.startsWith(trusted)
    }
}.getOrNull()

/** The same sum as in build.gradle.kts and scripts/release.mjs. */
fun codeOf(version: String): Int? {
    val parts = version.split(".").map { it.toIntOrNull() ?: return null }
    if (parts.size != 3 || parts.any { it < 0 } || parts[1] > 99 || parts[2] > 99) return null
    return parts[0] * 10_000 + parts[1] * 100 + parts[2]
}

/** Downloads may only come from the place the update file itself comes from. */
fun trustedPlace(updates: String): String = updates.substringBefore("/releases/", updates.substringBeforeLast("/")) + "/"

private const val DAY = 24 * 60 * 60 * 1000L

/** Without a word when Android lets the app update itself, unless a day has passed: many phones stop an app that is closed. */
fun offerUpdate(canBeSilent: Boolean, since: Long, now: Long): Boolean = !canBeSilent || now - since >= DAY

/** Products that became low since the last look. `before` is null the first time, when nothing is news. */
fun newlyLow(before: Set<String>?, now: List<String>): List<String> = if (before == null) emptyList() else now.filter { it !in before }

/** Android's speech errors, in the words the website already uses for the browser's. */
fun speechError(code: Int): String = when (code) {
    1, 2, 4, 11 -> "network"
    6, 7 -> "no-speech"
    9 -> "not-allowed"
    12, 13 -> "language-not-supported"
    else -> "failed"
}

/** Android refuses to speak very long texts in one piece. */
fun pieces(text: String, limit: Int = 3000): List<String> {
    val out = mutableListOf<String>()
    var rest = text.trim()
    while (rest.length > limit) {
        // After a sentence if there is one, otherwise between two words.
        val end = listOf(". ", "? ", "! ").maxOf { rest.lastIndexOf(it, limit - 1) }.takeIf { it > 0 }
            ?: rest.lastIndexOf(' ', limit - 1).takeIf { it > 0 }
            ?: (limit - 1)
        out += rest.substring(0, end + 1).trim()
        rest = rest.substring(end + 1).trim()
    }
    if (rest.isNotEmpty()) out += rest
    return out
}
