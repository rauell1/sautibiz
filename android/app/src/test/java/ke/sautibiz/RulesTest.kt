package ke.sautibiz

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RulesTest {
    private val place = trustedPlace("https://github.com/rauell1/sautibiz/releases/latest/download/update.json")
    private val hash = "ab".repeat(32)
    private fun file(
        version: String = "1.2.3", code: Int = 10203, sha: String = hash,
        url: String = "https://github.com/rauell1/sautibiz/releases/download/v1.2.3/sautibiz.apk",
    ) = """{"version":"$version","versionCode":$code,"url":"$url","sha256":"$sha"}"""

    @Test fun `version numbers sort the way people expect`() {
        assertEquals(10203, codeOf("1.2.3"))
        assertTrue(codeOf("0.10.0")!! > codeOf("0.9.9")!!)
        for (bad in listOf("1.2", "1.2.x", "", "1.100.0", "1.0.0-beta", "-1.0.0")) assertNull(bad, codeOf(bad))
    }

    @Test fun `reads a proper update file`() = assertEquals(Release("1.2.3", 10203, "https://github.com/rauell1/sautibiz/releases/download/v1.2.3/sautibiz.apk", hash), readRelease(file(), place))

    @Test fun `follows nothing that is wrong or points elsewhere`() {
        assertNotNull(readRelease(file(), place))
        assertNull(readRelease("<html>Sign in to this Wi-Fi</html>", place))
        assertNull(readRelease("{}", place))
        assertNull(readRelease(file(code = 99999), place))
        assertNull(readRelease(file(sha = "abc"), place))
        assertNull(readRelease(file(url = "https://example.com/sautibiz.apk"), place))
        assertNull(readRelease(file(url = "http://github.com/rauell1/sautibiz/x.apk"), place))
        assertNull(readRelease(file(url = "https://github.com/rauell1/sautibiz-evil/x.apk"), place))
    }

    @Test fun `alerts once for each time a product becomes low`() {
        assertEquals(emptyList<String>(), newlyLow(null, listOf("a")))
        assertEquals(listOf("b"), newlyLow(setOf("a"), listOf("a", "b")))
        assertEquals(emptyList<String>(), newlyLow(setOf("a", "b"), listOf("a")))
        assertEquals(listOf("b"), newlyLow(setOf("a"), listOf("a", "b")))
    }

    @Test fun `offers an update that could not install itself for a day`() {
        val day = 24 * 60 * 60 * 1000L
        assertTrue(offerUpdate(canBeSilent = false, since = 0, now = 1))
        assertEquals(false, offerUpdate(canBeSilent = true, since = 0, now = day - 1))
        assertTrue(offerUpdate(canBeSilent = true, since = 0, now = day))
    }

    @Test fun `splits long texts between sentences without losing words`() {
        val text = "You sold 3 packets of sugar. ".repeat(300).trim()
        val parts = pieces(text)
        assertTrue(parts.all { it.length <= 3000 && it.endsWith(".") })
        assertEquals(text, parts.joinToString(" "))
        assertEquals(emptyList<String>(), pieces("  "))
        assertEquals(7000, pieces("x".repeat(7000)).sumOf { it.length })
    }
}
