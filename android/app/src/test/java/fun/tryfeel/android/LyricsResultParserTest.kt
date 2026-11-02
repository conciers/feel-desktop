package `fun`.tryfeel.android
import org.json.JSONArray
import org.junit.Assert.*
import org.junit.Test
class LyricsResultParserTest {
 @Test fun repeatedLrcTimestampsArePreserved(){val result=LyricsResultParser.parse("[00:01.20][00:03.50]Fixture line","lrc");assertEquals(listOf(1200L,3500L),result.first.map{it.time});assertEquals("Fixture line",result.second)}
 @Test fun rejectsDifferentSongAndDoesNotUseMismatchedTiming(){val rows=JSONArray("""[{"trackName":"Hello","artistName":"Other","duration":200,"syncedLyrics":"[00:01]Wrong"},{"trackName":"Hello","artistName":"Adele","duration":400,"syncedLyrics":"[00:01]Different recording","plainLyrics":"Untimed fixture"}]""");val result=LyricsResultParser.fromLrclib(rows,Song("id","Hello","Adele",duration=200000));assertTrue(result.first.isEmpty());assertEquals("Untimed fixture",result.second)}
}
