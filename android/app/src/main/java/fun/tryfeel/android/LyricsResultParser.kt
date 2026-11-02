package `fun`.tryfeel.android
import org.json.JSONArray
object LyricsResultParser {
 fun parse(content:String,format:String):Pair<List<LyricLine>,String>{
  if(format!="lrc")return emptyList<LyricLine>() to content
  val stamp=Regex("\\[(\\d+):(\\d+(?:\\.\\d+)?)\\]")
  val lines=content.lines().flatMap{line->val text=line.replace(stamp,"").trim();stamp.findAll(line).map{LyricLine(it.groupValues[1].toLong()*60000+(it.groupValues[2].toDouble()*1000).toLong(),text)}.toList()}.sortedBy{it.time}
  return lines to content.lines().map{it.replace(stamp,"").trim()}.joinToString("\n")
 }
 private fun key(v:String)=java.text.Normalizer.normalize(v,java.text.Normalizer.Form.NFKD).lowercase().replace(Regex("[^\\p{L}\\p{N}]"),"")
 fun fromLrclib(rows:JSONArray,song:Song):Pair<List<LyricLine>,String>{
  val artist=key(song.artist.substringBefore(','));val title=key(song.title.replace(Regex("(?i)\\s*[\\[(](official|lyrics|audio|video).*"),""))
  val matches=(0 until rows.length()).map{rows.getJSONObject(it)}.filter{key(it.optString("trackName"))==title&&key(it.optString("artistName")).contains(artist)}
  fun fits(r:org.json.JSONObject)=song.duration==0L||r.optDouble("duration")==0.0||kotlin.math.abs(r.optDouble("duration")*1000-song.duration)<=maxOf(5000.0,song.duration*.03)
  val ordered=matches.sortedByDescending{if(fits(it)&&!it.optString("syncedLyrics").let{v->v.isBlank()||v=="null"})1 else 0}
  for(row in ordered){val sync=row.optString("syncedLyrics").takeIf{it!="null"}.orEmpty();val plain=row.optString("plainLyrics").takeIf{it!="null"}.orEmpty();if(sync.isNotBlank()&&fits(row))return parse(sync,"lrc");if(plain.isNotBlank())return parse(plain,"plain");if(sync.isNotBlank())return emptyList<LyricLine>() to parse(sync,"lrc").second}
  return emptyList<LyricLine>() to "No lyrics found for this track."
 }
}
