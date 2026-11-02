package `fun`.tryfeel.android
import android.content.Context
import androidx.media3.common.*
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.session.*

object NativePlayback {
 var player:ExoPlayer?=null
 fun obtain(context:Context):ExoPlayer=player?:ExoPlayer.Builder(context.applicationContext).build().also{
  it.setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(),true)
  it.setHandleAudioBecomingNoisy(true);player=it
 }
}
class PlaybackService:MediaSessionService(){
 private var session:MediaSession?=null
 override fun onCreate(){super.onCreate();session=MediaSession.Builder(this,NativePlayback.obtain(this)).build()}
 override fun onGetSession(controllerInfo:MediaSession.ControllerInfo):MediaSession?=session
 override fun onDestroy(){session?.release();session=null;super.onDestroy()}
}
