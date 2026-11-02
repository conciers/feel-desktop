package `fun`.tryfeel.android

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.BackHandler
import androidx.activity.viewModels
import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.*
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import androidx.lifecycle.viewmodel.compose.viewModel
import coil.compose.AsyncImage
import com.kyant.backdrop.Backdrop
import com.kyant.backdrop.drawBackdrop
import com.kyant.backdrop.effects.*
import com.kyant.backdrop.backdrops.*
import com.kyant.backdrop.catalog.components.*
import kotlinx.coroutines.launch
import java.util.Calendar

class MainActivity:ComponentActivity(){
 private val model:NativeModel by viewModels()
 private var pausedByFocus=false
 override fun onCreate(savedInstanceState:Bundle?){super.onCreate(savedInstanceState);setContent{MaterialTheme(colorScheme=darkColorScheme(primary=Color.White,background=Color(0xFF080808),surface=Color(0xFF161616))){FeelApp(model)}}}
 override fun onStop(){model.remoteVisible=false;if(model.focusOnly&&model.playing){pausedByFocus=true;model.player.pause()};super.onStop()}
 override fun onStart(){super.onStart();model.remoteVisible=true;if(pausedByFocus){pausedByFocus=false;model.player.play()}}
}
private val White=Color(0xFFF4F4F4)
private val Muted=Color(0xFF969696)
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun FeelApp(m:NativeModel){
 var page by rememberSaveable{mutableStateOf("home")}
 var tab by rememberSaveable{mutableIntStateOf(0)}
 var fullPlayer by rememberSaveable{mutableStateOf(false)}
 var showProfile by rememberSaveable{mutableStateOf(false)}
 var showCreate by remember{mutableStateOf(false)}
 var showQueue by remember{mutableStateOf(false)}
 var showDevices by remember{mutableStateOf(false)}
 val backdrop=rememberLayerBackdrop()
 val controlsBackdrop=rememberCanvasBackdrop{drawRect(Brush.linearGradient(listOf(Color(m.backgroundColor).copy(alpha=.22f),Color(0xFF111111))))}
 val scope=rememberCoroutineScope()
 BackHandler(enabled=fullPlayer||page !in listOf("home","library","settings")||showProfile||m.selectedPlaylist!=null){when{fullPlayer->fullPlayer=false;showProfile->showProfile=false;m.selectedPlaylist!=null->m.selectedPlaylist=null;else->page="home"}}
 Box(Modifier.fillMaxSize().background(Color(0xFF080808)).statusBarsPadding().navigationBarsPadding()){
  Box(Modifier.fillMaxSize().layerBackdrop(backdrop)){
   if(m.animatedBackgrounds){val transition=rememberInfiniteTransition(label="page background");val phase by transition.animateFloat(0f,1f,infiniteRepeatable(tween(16000,easing=LinearEasing),RepeatMode.Reverse),label="background motion");Canvas(Modifier.fillMaxSize()){drawRect(Brush.radialGradient(listOf(Color(m.backgroundColor).copy(alpha=.46f),Color.Transparent),center=androidx.compose.ui.geometry.Offset(size.width*phase,size.height*.2f),radius=size.maxDimension*.8f))}}

   if(m.user==null)AuthScreen(m,controlsBackdrop) else if(fullPlayer)PlayerScreen(m,controlsBackdrop,{fullPlayer=false},{showQueue=true},{showDevices=true}) else if(showProfile)ProfileScreen(m,controlsBackdrop){showProfile=false} else if(m.selectedPlaylist!=null)PlaylistScreen(m,controlsBackdrop){m.selectedPlaylist=null} else AnimatedContent(page,label="page",transitionSpec={fadeIn(tween(170))+slideInHorizontally{it/12} togetherWith fadeOut(tween(120))}){destination->
    when(destination){
     "library"->LibraryScreen(m,controlsBackdrop,{m.openPlaylist(it)},{showCreate=true})
     "settings"->SettingsScreen(m,controlsBackdrop,{showProfile=true},{showDevices=true})
     "search"->SearchScreen(m,controlsBackdrop)
     else->HomeScreen(m,controlsBackdrop,{showProfile=true},{showDevices=true})
    }
   }
  }
  if(m.user!=null&&!fullPlayer){
   Column(Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(horizontal=14.dp).padding(bottom=10.dp),verticalArrangement=Arrangement.spacedBy(12.dp)){
    m.current?.let{MiniPlayer(m,backdrop,{fullPlayer=true},{showQueue=true})}
    Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(8.dp),verticalAlignment=Alignment.CenterVertically){
     LiquidBottomTabs(selectedTabIndex={tab},onTabSelected={tab=it;page=listOf("home","library","settings")[it];m.selectedPlaylist=null;showProfile=false},backdrop=backdrop,tabsCount=3,modifier=Modifier.weight(1f)){
      listOf(Triple("Home",Icons.Rounded.Home,"home"),Triple("Library",Icons.Rounded.LibraryMusic,"library"),Triple("Settings",Icons.Rounded.Settings,"settings")).forEachIndexed{index,(label,icon,id)->
       LiquidBottomTab(onClick={tab=index;page=id;m.selectedPlaylist=null;showProfile=false}){
        Icon(icon,label,tint=if(tab==index)White else Color(0xFFBBBBBB),modifier=Modifier.size(27.dp))
        Text(label,fontSize=12.sp,color=if(tab==index)White else Color(0xFFBBBBBB),lineHeight=13.sp)
       }
      }
     }
     LiquidButton(onClick={page="search";showProfile=false;m.selectedPlaylist=null},backdrop=backdrop,modifier=Modifier.size(64.dp),surfaceColor=Color(0xFF161616).copy(.6f)){
      Icon(Icons.Rounded.Search,"Search",tint=White,modifier=Modifier.size(27.dp))
     }
    }
   }
  }
  if(showDevices){ModalBottomSheet(onDismissRequest={showDevices=false},containerColor=Color(0xFF111111)){
   Column(Modifier.fillMaxWidth().padding(22.dp),verticalArrangement=Arrangement.spacedBy(14.dp)){
    Text("Feel Connect",fontSize=26.sp,fontWeight=FontWeight.Bold,color=White)
    Text("Control a player signed in to your Feel account.",fontSize=13.sp,color=Muted)
    LiquidButton(onClick={m.selectDevice(null);showDevices=false},backdrop=backdrop,modifier=Modifier.fillMaxWidth()){Icon(Icons.Rounded.PhoneAndroid,null,tint=White);Text("This phone",color=White)}
    if(m.devices.isEmpty())Text("Open the updated Feel app on your computer and sign in with the same account.",color=Muted,fontSize=13.sp,modifier=Modifier.padding(vertical=20.dp))
    m.devices.forEach{device->val online=m.repository.serverNow()-device.optLong("updatedAt")<30000;LiquidButton(onClick={if(online){m.selectDevice(device);showDevices=false}},backdrop=backdrop,modifier=Modifier.fillMaxWidth()){Icon(Icons.Rounded.Computer,null,tint=White);Column(Modifier.weight(1f)){Text(device.optString("name","Computer"),color=White);Text(if(online)device.optJSONObject("state")?.optJSONObject("track")?.optString("title")?:"Ready to play"else"Offline",color=Muted,fontSize=11.sp)};if(m.remoteTarget?.optString("id")==device.optString("id"))Icon(Icons.Rounded.Check,null,tint=White)}}
    Spacer(Modifier.height(20.dp))
   }
  }}
  if(showCreate){var title by remember{mutableStateOf("")};AlertDialog(onDismissRequest={showCreate=false},title={Text("New playlist")},text={OutlinedTextField(title,{title=it},label={Text("Playlist name")},singleLine=true)},confirmButton={TextButton(onClick={m.createPlaylist(title);showCreate=false}){Text("Create")}},dismissButton={TextButton(onClick={showCreate=false}){Text("Cancel")}})}
  if(showQueue){ModalBottomSheet(onDismissRequest={showQueue=false},containerColor=Color(0xFF141414)){
   Row(Modifier.fillMaxWidth().padding(20.dp),horizontalArrangement=Arrangement.SpaceBetween){Text("Queue",fontSize=26.sp,fontWeight=FontWeight.Bold);IconButton(onClick={m.clearRemoteQueue()}){Icon(Icons.Rounded.ClearAll,"Clear queue",tint=White)}};LazyColumn(Modifier.fillMaxWidth().heightIn(max=500.dp)){itemsIndexed(m.queue){index,song->Row(verticalAlignment=Alignment.CenterVertically){Box(Modifier.weight(1f)){SongRow(song,m,{m.play(song,m.queue)})};IconButton(onClick={m.removeQueue(index)}){Icon(Icons.Rounded.RemoveCircleOutline,"Remove from queue",tint=Muted)}}}}
  }}
  m.error?.let{message->AlertDialog(onDismissRequest={m.error=null},title={Text("Feel")},text={Text(message)},confirmButton={TextButton(onClick={m.error=null}){Text("OK")}})}
 }
}
@Composable private fun AuthScreen(m:NativeModel,backdrop:Backdrop){
 var register by remember{mutableStateOf(false)};var email by rememberSaveable{mutableStateOf("")};var password by rememberSaveable{mutableStateOf("")};var username by rememberSaveable{mutableStateOf("")};var name by rememberSaveable{mutableStateOf("")};var visible by remember{mutableStateOf(false)}
 Column(Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(horizontal=26.dp,vertical=36.dp),verticalArrangement=Arrangement.Center,horizontalAlignment=Alignment.CenterHorizontally){
  Image(painterResource(R.drawable.feel_icon),"Feel",Modifier.size(76.dp).clip(RoundedCornerShape(22.dp)))
  Spacer(Modifier.height(26.dp));Text(if(register)"Make it yours." else "Welcome to Feel.",fontSize=30.sp,fontWeight=FontWeight.Bold,color=White)
  Text(if(register)"Your music starts here." else "Your music, your way.",color=Muted,modifier=Modifier.padding(top=8.dp,bottom=32.dp))
  Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(10.dp)){
   LiquidButton(onClick={register=false},backdrop=backdrop,modifier=Modifier.weight(1f),surfaceColor=if(!register)Color.White.copy(.16f)else Color.Transparent){Text("Sign in",color=White)}
   LiquidButton(onClick={register=true},backdrop=backdrop,modifier=Modifier.weight(1f),surfaceColor=if(register)Color.White.copy(.16f)else Color.Transparent){Text("Create account",color=White)}
  }
  Spacer(Modifier.height(20.dp));OutlinedTextField(email,{email=it},label={Text("Email")},singleLine=true,keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Email),modifier=Modifier.fillMaxWidth().liquidSurface(backdrop,16.dp),shape=RoundedCornerShape(16.dp))
  Spacer(Modifier.height(12.dp));OutlinedTextField(password,{password=it},label={Text("Password")},singleLine=true,visualTransformation=if(visible)VisualTransformation.None else PasswordVisualTransformation(),trailingIcon={IconButton(onClick={visible=!visible}){Icon(if(visible)Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,"Show password")}},modifier=Modifier.fillMaxWidth().liquidSurface(backdrop,16.dp),shape=RoundedCornerShape(16.dp))
  AnimatedVisibility(register){Column{Spacer(Modifier.height(12.dp));OutlinedTextField(username,{username=it},label={Text("Username")},singleLine=true,modifier=Modifier.fillMaxWidth().liquidSurface(backdrop,16.dp),shape=RoundedCornerShape(16.dp));Spacer(Modifier.height(12.dp));OutlinedTextField(name,{name=it},label={Text("Display name")},singleLine=true,modifier=Modifier.fillMaxWidth().liquidSurface(backdrop,16.dp),shape=RoundedCornerShape(16.dp))}}
  Spacer(Modifier.height(28.dp));LiquidButton(onClick={if(!m.busy)m.authenticate(email.trim(),password,username.trim(),name.trim(),register)},backdrop=backdrop,modifier=Modifier.fillMaxWidth(),surfaceColor=Color.White.copy(.14f)){
   if(m.busy)CircularProgressIndicator(Modifier.size(20.dp),color=White,strokeWidth=2.dp)else Text(if(register)"Create account" else "Sign in",color=White,fontWeight=FontWeight.SemiBold)
  }
 }
}
@Composable private fun PageTitle(title:String,trailing:(@Composable ()->Unit)?=null){Row(Modifier.fillMaxWidth().padding(bottom=20.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.SpaceBetween){Text(title,color=White,fontSize=29.sp,fontWeight=FontWeight.Bold);trailing?.invoke()}}
@Composable private fun HomeScreen(m:NativeModel,backdrop:Backdrop,profile:()->Unit,devices:()->Unit){
 LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(start=20.dp,end=20.dp,top=24.dp,bottom=190.dp),verticalArrangement=Arrangement.spacedBy(22.dp)){
  item{Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.SpaceBetween){Column{val hour=Calendar.getInstance().get(Calendar.HOUR_OF_DAY);Text(if(hour<12)"Good morning,"else if(hour<18)"Good afternoon,"else "Good evening,",color=Muted,fontSize=15.sp);Text(m.user?.optString("displayName")?:"Feel",fontSize=27.sp,fontWeight=FontWeight.Bold,color=White)};Row(verticalAlignment=Alignment.CenterVertically){IconButton(onClick=devices){Icon(Icons.Rounded.Devices,"Connect to computer",tint=White)};ProfileAvatar(m.user?.optString("avatarUrl").orEmpty(),m.user?.optString("displayName").orEmpty(),profile)}}}
  if(m.liked.isNotEmpty())item{TrackShelf("Jump back in",m.liked.take(12),m)}
  item{TrackShelf("Releases",m.home,m)}
  if(m.home.isEmpty())item{Column(Modifier.fillMaxWidth().padding(top=70.dp),horizontalAlignment=Alignment.CenterHorizontally){Icon(Icons.Rounded.MusicNote,null,tint=Muted,modifier=Modifier.size(40.dp));Spacer(Modifier.height(14.dp));Text("Find your next favorite.",color=White,fontSize=20.sp,fontWeight=FontWeight.SemiBold);Text("Search for a song or artist to get started.",color=Muted,fontSize=13.sp,modifier=Modifier.padding(top=8.dp));Spacer(Modifier.height(24.dp));LiquidButton(onClick={m.refresh()},backdrop=backdrop){Text("Refresh",color=White)}}}
 }
}
@Composable private fun TrackShelf(title:String,songs:List<Song>,m:NativeModel){Column{Text(title,color=White,fontSize=22.sp,fontWeight=FontWeight.Bold,modifier=Modifier.padding(bottom=13.dp));LazyRow(horizontalArrangement=Arrangement.spacedBy(14.dp)){items(songs,key={it.id}){song->Column(Modifier.width(148.dp).clickable{m.play(song,songs)}){Cover(song.cover,Modifier.size(148.dp).clip(RoundedCornerShape(16.dp)));Text(song.title,color=White,fontSize=14.sp,maxLines=1,overflow=TextOverflow.Ellipsis,fontWeight=FontWeight.Medium,modifier=Modifier.padding(top=8.dp));Text(song.artist,color=Muted,fontSize=12.sp,maxLines=1,overflow=TextOverflow.Ellipsis)}}}}}
@Composable private fun Cover(url:String,modifier:Modifier){Box(modifier.background(Color(0xFF202020)),contentAlignment=Alignment.Center){if(url.isNotBlank())AsyncImage(url,null,Modifier.fillMaxSize(),contentScale=androidx.compose.ui.layout.ContentScale.Crop)else Icon(Icons.Rounded.MusicNote,null,tint=Muted,modifier=Modifier.size(28.dp))}}
@Composable private fun ProfileAvatar(url:String,name:String,click:()->Unit){Box(Modifier.size(45.dp).clip(CircleShape).background(Color(0xFF343434)).clickable(onClick=click),contentAlignment=Alignment.Center){if(url.isNotBlank())AsyncImage(url,"Profile",Modifier.fillMaxSize(),contentScale=androidx.compose.ui.layout.ContentScale.Crop)else Text(name.take(1).uppercase(),color=White,fontSize=21.sp,fontWeight=FontWeight.Bold)}}
@Composable private fun SearchScreen(m:NativeModel,backdrop:Backdrop){Column(Modifier.fillMaxSize().padding(horizontal=20.dp).padding(top=24.dp)){
 PageTitle("Search");OutlinedTextField(m.query,{m.search(it)},placeholder={Text("Songs, artists, albums")},leadingIcon={Icon(Icons.Rounded.Search,null)},trailingIcon={if(m.query.isNotEmpty())IconButton(onClick={m.search("")}){Icon(Icons.Rounded.Close,"Clear search")}},singleLine=true,shape=RoundedCornerShape(24.dp),modifier=Modifier.fillMaxWidth())
 Row(Modifier.fillMaxWidth().padding(top=14.dp),horizontalArrangement=Arrangement.spacedBy(10.dp)){listOf("YouTube","SoundCloud").forEach{provider->LiquidButton(onClick={m.source=provider;m.search(m.query)},backdrop=backdrop,surfaceColor=if(m.source==provider)Color.White.copy(.16f)else Color.Transparent){Text(provider,color=White,fontSize=12.sp)}}}
 if(m.busy)LinearProgressIndicator(Modifier.fillMaxWidth().padding(vertical=12.dp),color=White)
 LazyColumn(contentPadding=PaddingValues(top=18.dp,bottom=190.dp)){items(m.results,key={it.id}){SongRow(it,m,{m.play(it,m.results)})};if(!m.busy&&m.query.isNotBlank()&&m.results.isEmpty())item{Text("No songs found. Try another title or artist.",color=Muted,modifier=Modifier.padding(vertical=32.dp))}}
}}
@Composable private fun SongRow(song:Song,m:NativeModel,onClick:()->Unit){var menu by remember{mutableStateOf(false)};var add by remember{mutableStateOf(false)}
 val rowBackdrop=rememberCanvasBackdrop{drawRect(Brush.linearGradient(listOf(Color(m.backgroundColor).copy(alpha=.12f),Color(0xFF171717))))}
 val interaction=remember{MutableInteractionSource()};val pressed by interaction.collectIsPressedAsState();val pressScale by animateFloatAsState(if(pressed).975f else 1f,spring(.75f,420f),label="track press")
 Row(Modifier.fillMaxWidth().padding(vertical=4.dp).scale(pressScale).liquidSurface(rowBackdrop,16.dp).clickable(interactionSource=interaction,indication=null,onClick=onClick).padding(horizontal=10.dp,vertical=9.dp),verticalAlignment=Alignment.CenterVertically){Cover(song.cover,Modifier.size(52.dp).clip(RoundedCornerShape(10.dp)));Column(Modifier.weight(1f).padding(horizontal=12.dp)){Text(song.title,color=if(m.current?.id==song.id)Color.White else White,fontWeight=FontWeight.Medium,maxLines=1,overflow=TextOverflow.Ellipsis,fontSize=14.sp);Text(song.artist,color=Muted,fontSize=12.sp,maxLines=1,overflow=TextOverflow.Ellipsis,modifier=Modifier.padding(top=3.dp))};Box{IconButton(onClick={menu=true}){Icon(Icons.Rounded.MoreVert,"Track options",tint=Muted)};DropdownMenu(expanded=menu,onDismissRequest={menu=false},modifier=Modifier.liquidSurface(rowBackdrop,20.dp),containerColor=Color.Transparent){
 DropdownMenuItem(text={Text(if(m.liked.any{it.id==song.id})"Unlike"else"Like")},onClick={menu=false;m.like(song)})
 DropdownMenuItem(text={Text("Add to playlist")},onClick={menu=false;add=true})
 DropdownMenuItem(text={Text("Play next")},onClick={menu=false;m.queueSong(song)})
 }} }
 if(add)AlertDialog(onDismissRequest={add=false},title={Text("Add to playlist")},text={Column{m.playlists.forEach{p->TextButton(onClick={m.addToPlaylist(p.id,song);add=false}){Text(p.title)}}}},confirmButton={TextButton(onClick={add=false}){Text("Close")}})
}
@Composable private fun LibraryScreen(m:NativeModel,backdrop:Backdrop,open:(String)->Unit,create:()->Unit){
 val offline=m.offlinePlaylists()
 LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(20.dp,24.dp,20.dp,190.dp),verticalArrangement=Arrangement.spacedBy(12.dp)){
  item{PageTitle("Library"){LiquidButton(onClick=create,backdrop=backdrop){Icon(Icons.Rounded.Add,"New playlist",tint=White)}}}
  item{LibraryCard("Liked songs","${m.liked.size} songs",Icons.Rounded.Favorite,Color(0xFF7061B2)){open("likes")}}
  if(offline.isNotEmpty()){item{Text("Downloaded",fontSize=21.sp,fontWeight=FontWeight.Bold,color=White,modifier=Modifier.padding(top=10.dp))};items(offline,key={"offline:"+it.id}){p->LibraryCard(p.title,"${p.songs.count{m.audioFile(it).exists()}} of ${p.count} tracks saved",Icons.Rounded.Download,Color(0xFF2A5653)){m.selectedPlaylist=p}}}
  item{Text("Playlists",fontSize=21.sp,fontWeight=FontWeight.Bold,color=White,modifier=Modifier.padding(top=10.dp))}
  items(m.playlists,key={it.id}){p->LibraryCard(p.title,"${p.count} tracks",Icons.Rounded.QueueMusic,Color(0xFF333333)){open(p.id)}}
 }
}
@Composable private fun LibraryCard(title:String,subtitle:String,icon:androidx.compose.ui.graphics.vector.ImageVector,color:Color,click:()->Unit){
 val surface=rememberCanvasBackdrop{drawRect(Brush.linearGradient(listOf(color.copy(alpha=.22f),Color(0xFF171717))))}
 LiquidButton(onClick=click,backdrop=surface,modifier=Modifier.fillMaxWidth().height(82.dp),surfaceColor=Color.White.copy(alpha=.025f)){
  Box(Modifier.size(54.dp).clip(RoundedCornerShape(13.dp)).background(Brush.linearGradient(listOf(color,Color(0xFF131313)))),contentAlignment=Alignment.Center){Icon(icon,null,tint=White,modifier=Modifier.size(28.dp))}
  Column(Modifier.padding(start=8.dp).weight(1f)){Text(title,color=White,fontSize=16.sp,fontWeight=FontWeight.Medium);Text(subtitle,color=Muted,fontSize=12.sp,modifier=Modifier.padding(top=4.dp))}
  Icon(Icons.Rounded.ChevronRight,null,tint=Muted)
 }
}
@Composable private fun PlaylistScreen(m:NativeModel,backdrop:Backdrop,back:()->Unit){val p=m.selectedPlaylist?:return
 LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(20.dp,20.dp,20.dp,190.dp)){
  item{IconButton(onClick=back){Icon(Icons.Rounded.ArrowBack,"Back",tint=White)};Text(p.title,fontSize=30.sp,fontWeight=FontWeight.Bold,color=White,modifier=Modifier.padding(top=8.dp));Text("${p.count} tracks",color=Muted,modifier=Modifier.padding(top=8.dp,bottom=22.dp));Row(horizontalArrangement=Arrangement.spacedBy(12.dp)){
   LiquidButton(onClick={p.songs.firstOrNull()?.let{m.play(it,p.songs)}},backdrop=backdrop,surfaceColor=Color.White.copy(.14f)){Icon(Icons.Rounded.PlayArrow,"Play",tint=White);Text("Play all",color=White)}
   LiquidButton(onClick={p.songs.shuffled().let{songs->songs.firstOrNull()?.let{m.play(it,songs)}}},backdrop=backdrop){Icon(Icons.Rounded.Shuffle,"Shuffle",tint=White)}
   LiquidButton(onClick={m.download(p)},backdrop=backdrop){Icon(if(m.isDownloaded(p))Icons.Rounded.DownloadDone else Icons.Rounded.Download,"Download",tint=White)}
  };m.downloads[p.id]?.let{Text("Downloading ${it.first} out of ${it.second}",color=Muted,fontSize=12.sp,modifier=Modifier.padding(vertical=12.dp))};Spacer(Modifier.height(20.dp))}
  items(p.songs){song->SongRow(song,m,{m.play(song,p.songs)})}
 }
}
@Composable private fun MiniPlayer(m:NativeModel,backdrop:Backdrop,open:()->Unit,queue:()->Unit){val song=m.current?:return
 LiquidButton(onClick=open,backdrop=backdrop,modifier=Modifier.fillMaxWidth(),surfaceColor=Color(0xFF262626).copy(.65f)){
  Cover(song.cover,Modifier.size(36.dp).clip(RoundedCornerShape(9.dp)));Column(Modifier.weight(1f)){Text(song.title,color=White,fontSize=13.sp,maxLines=1,overflow=TextOverflow.Ellipsis);Text(m.remoteTarget?.optString("name")?.let{"Playing on $it"}?:song.artist,color=Muted,fontSize=11.sp,maxLines=1,overflow=TextOverflow.Ellipsis)}
  IconButton(onClick={m.toggle()},modifier=Modifier.size(34.dp)){if(m.loading)CircularProgressIndicator(Modifier.size(18.dp),strokeWidth=2.dp,color=White)else Icon(if(m.playing)Icons.Rounded.Pause else Icons.Rounded.PlayArrow,"Play or pause",tint=White)}
  IconButton(onClick={m.next()},modifier=Modifier.size(30.dp)){Icon(Icons.Rounded.SkipNext,"Next",tint=White)}
 }
}
@Composable private fun PlayerScreen(m:NativeModel,backdrop:Backdrop,back:()->Unit,queue:()->Unit,devices:()->Unit){val song=m.current?:return
 var lyrics by rememberSaveable{mutableStateOf(false)}
 Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp),horizontalAlignment=Alignment.CenterHorizontally){
  Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween){IconButton(onClick=back){Icon(Icons.Rounded.KeyboardArrowDown,"Close player",tint=White)};Text("NOW PLAYING",color=Muted,fontSize=11.sp,letterSpacing=2.sp,modifier=Modifier.padding(top=16.dp));Row{IconButton(onClick=devices){Icon(Icons.Rounded.Devices,"Choose playback device",tint=White)};IconButton(onClick=queue){Icon(Icons.Rounded.QueueMusic,"Queue",tint=White)}}}
  AnimatedContent(lyrics,label="lyrics"){show->if(show){LyricsPanel(m,Modifier.fillMaxWidth().height(340.dp))}else Cover(song.cover,Modifier.padding(top=25.dp,bottom=24.dp).fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(28.dp)))}
  Row(Modifier.fillMaxWidth().padding(top=18.dp,bottom=20.dp),verticalAlignment=Alignment.CenterVertically){Column(Modifier.weight(1f)){Text(song.title,color=White,fontSize=23.sp,fontWeight=FontWeight.Bold,maxLines=2,overflow=TextOverflow.Ellipsis);Text(song.artist,color=Muted,fontSize=15.sp,modifier=Modifier.padding(top=6.dp))};IconButton(onClick={m.like(song)}){Icon(if(m.liked.any{it.id==song.id})Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,"Like",tint=White)}}
  LiquidSlider(value={m.position.toFloat().coerceAtMost(m.duration.toFloat().coerceAtLeast(1f))},onValueChange={m.seek(it)},valueRange=0f..m.duration.toFloat().coerceAtLeast(1f),visibilityThreshold=100f,backdrop=backdrop)
  Row(Modifier.fillMaxWidth().padding(top=5.dp),horizontalArrangement=Arrangement.SpaceBetween){Text(time(m.position),color=Muted,fontSize=11.sp);Text(time(m.duration),color=Muted,fontSize=11.sp)}
  Row(Modifier.fillMaxWidth().padding(vertical=22.dp),horizontalArrangement=Arrangement.SpaceEvenly,verticalAlignment=Alignment.CenterVertically){
   IconButton(onClick={m.toggleShuffle()}){Icon(Icons.Rounded.Shuffle,"Shuffle",tint=if(m.shuffle)White else Muted)}
   IconButton(onClick={m.cycleRepeat()}){Icon(if(m.repeat==2)Icons.Rounded.RepeatOne else Icons.Rounded.Repeat,"Repeat",tint=if(m.repeat>0)White else Muted)}
   IconButton(onClick={m.previous()}){Icon(Icons.Rounded.SkipPrevious,"Previous",tint=White,modifier=Modifier.size(34.dp))}
   LiquidButton(onClick={m.toggle()},backdrop=backdrop,modifier=Modifier.size(68.dp),surfaceColor=Color.White.copy(.17f)){Icon(if(m.playing)Icons.Rounded.Pause else Icons.Rounded.PlayArrow,"Play or pause",tint=White,modifier=Modifier.size(34.dp))}
   IconButton(onClick={m.next()}){Icon(Icons.Rounded.SkipNext,"Next",tint=White,modifier=Modifier.size(34.dp))}
   IconButton(onClick={lyrics=!lyrics}){Icon(Icons.Rounded.Lyrics,"Lyrics",tint=if(lyrics)White else Muted)}
  }
  Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(14.dp)){Icon(Icons.Rounded.VolumeDown,null,tint=Muted);Box(Modifier.weight(1f)){LiquidSlider(value={m.volume},onValueChange={m.setPlayerVolume(it)},valueRange=0f..1f,visibilityThreshold=.001f,backdrop=backdrop)};Icon(Icons.Rounded.VolumeUp,null,tint=Muted)}
 }
}
private fun time(ms:Long):String{val sec=ms/1000;return "${sec/60}:${(sec%60).toString().padStart(2,'0')}"}
@Composable private fun LyricsPanel(m:NativeModel,modifier:Modifier){val state=rememberLazyListState();val active=m.lyricLines.indexOfLast{it.time<=m.position};LaunchedEffect(active){if(active>=0)state.animateScrollToItem((active-1).coerceAtLeast(0))}
 if(m.lyricLoading)Box(modifier,contentAlignment=Alignment.Center){CircularProgressIndicator(color=White)}else if(m.lyricLines.isEmpty())Column(modifier.verticalScroll(rememberScrollState())){Text("Lyrics aren't synchronized",fontSize=11.sp,color=Muted,modifier=Modifier.padding(bottom=16.dp));Text(m.plainLyrics.ifBlank{"No lyrics found for this track."},fontSize=26.sp,fontWeight=FontWeight.Bold,color=White,lineHeight=37.sp)}else LazyColumn(modifier,state=state,contentPadding=PaddingValues(vertical=45.dp),verticalArrangement=Arrangement.spacedBy(18.dp)){itemsIndexed(m.lyricLines){index,line->val alpha by animateFloatAsState(if(index==active)1f else .3f,tween(300),label="lyric highlight");Text(line.text.ifBlank{"•••"},fontSize=28.sp,lineHeight=36.sp,fontWeight=FontWeight.Bold,color=White.copy(alpha=alpha),modifier=Modifier.clickable{m.seek(line.time.toFloat())})}}
}
@Composable private fun SettingsScreen(m:NativeModel,backdrop:Backdrop,profile:()->Unit,devices:()->Unit){
 LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(20.dp,24.dp,20.dp,190.dp),verticalArrangement=Arrangement.spacedBy(16.dp)){
  item{PageTitle("Settings")}
  item{LibraryCard(m.user?.optString("displayName")?:"Profile","Edit your profile",Icons.Rounded.Person,Color(0xFF393939),profile)}
  item{LibraryCard("Devices","Control music on your computer",Icons.Rounded.Devices,Color(0xFF343434),devices)}
  item{SettingsHeading("Playback")}
  item{SettingsToggle("Only when focused","Pause when you leave Feel",m.focusOnly,{m.setting("focusOnly",it)},backdrop)}
  item{SettingsRange("Playback speed",String.format("%.2fx",m.speed),m.speed,.5f..2f,{m.setPlayerSpeed(it)},backdrop)}
  item{SettingsRange("Pitch",String.format("%.2fx",m.pitch),m.pitch,.5f..2f,{m.setPlayerPitch(it)},backdrop)}
  item{SettingsHeading("Appearance")}
  item{SettingsToggle("Animated backgrounds","Artwork-inspired motion",m.animatedBackgrounds,{m.setting("animations",it)},backdrop)}
  item{SettingsHeading("Account")}
  item{LiquidButton(onClick={m.logout()},backdrop=backdrop,modifier=Modifier.fillMaxWidth()){Icon(Icons.Rounded.Logout,null,tint=White);Text("Sign out",color=White)}}
  item{Text("Feel for Android · Native preview\nAndroidLiquidGlass by Kyant0 · Apache-2.0",fontSize=11.sp,color=Muted,lineHeight=18.sp,modifier=Modifier.padding(top=24.dp))}
 }
}
@Composable private fun SettingsHeading(title:String){Text(title,color=Muted,fontSize=12.sp,fontWeight=FontWeight.SemiBold,modifier=Modifier.padding(top=10.dp))}
@Composable private fun SettingsToggle(title:String,description:String,value:Boolean,change:(Boolean)->Unit,backdrop:Backdrop){Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).liquidSurface(backdrop,20.dp).padding(16.dp),verticalAlignment=Alignment.CenterVertically){Column(Modifier.weight(1f)){Text(title,color=White,fontSize=14.sp);Text(description,color=Muted,fontSize=11.sp,modifier=Modifier.padding(top=4.dp))};LiquidToggle(selected={value},onSelect=change,backdrop=backdrop)}}
@Composable private fun SettingsRange(title:String,label:String,value:Float,range:ClosedFloatingPointRange<Float>,change:(Float)->Unit,backdrop:Backdrop){Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).liquidSurface(backdrop,20.dp).padding(18.dp)){Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween){Text(title,color=White,fontSize=14.sp);Text(label,color=Muted,fontSize=12.sp)};Spacer(Modifier.height(16.dp));LiquidSlider(value={value},onValueChange=change,valueRange=range,visibilityThreshold=.001f,backdrop=backdrop)}}
@Composable private fun ProfileScreen(m:NativeModel,backdrop:Backdrop,back:()->Unit){var name by remember{mutableStateOf(m.user?.optString("displayName").orEmpty())};var bio by remember{mutableStateOf(m.user?.optString("bio").orEmpty())}
 Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp).padding(bottom=180.dp)){IconButton(onClick=back){Icon(Icons.Rounded.ArrowBack,"Back",tint=White)};Spacer(Modifier.height(24.dp));ProfileAvatar(m.user?.optString("avatarUrl").orEmpty(),name){};Text("@${m.user?.optString("username").orEmpty()}",color=Muted,modifier=Modifier.padding(vertical=15.dp));OutlinedTextField(name,{name=it},label={Text("Display name")},modifier=Modifier.fillMaxWidth().liquidSurface(backdrop,16.dp),shape=RoundedCornerShape(16.dp));Spacer(Modifier.height(14.dp));OutlinedTextField(bio,{bio=it},label={Text("Bio")},modifier=Modifier.fillMaxWidth().liquidSurface(backdrop,16.dp),shape=RoundedCornerShape(16.dp));Spacer(Modifier.height(24.dp));LiquidButton(onClick={m.saveProfile(name,bio);back()},backdrop=backdrop,modifier=Modifier.fillMaxWidth()){Text("Save profile",color=White)};Spacer(Modifier.height(30.dp));Text("Your library",fontSize=22.sp,fontWeight=FontWeight.Bold,color=White);Text("${m.liked.size} liked songs · ${m.playlists.size} playlists",color=Muted,modifier=Modifier.padding(top=10.dp))}
}

private fun Modifier.liquidSurface(backdrop:Backdrop,radius:Dp)=drawBackdrop(backdrop=backdrop,shape={RoundedCornerShape(radius)},effects={vibrancy();blur(12.dp.toPx());lens(10.dp.toPx(),18.dp.toPx())},onDrawSurface={drawRect(Color.White.copy(alpha=.045f))})
