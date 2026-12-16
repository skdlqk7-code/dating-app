import React, { useMemo, useRef, useState } from 'react';
import {
  Alert, Image, KeyboardAvoidingView, PanResponder, Platform, SafeAreaView,
  ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import type { Profile } from './src/types';
import { useDatingApp } from './src/useDatingApp';

const coral = '#F26F69';

function Pill({ children }: { children: React.ReactNode }) {
  return <View style={styles.pill}><Text style={styles.pillText}>{children}</Text></View>;
}

function App() {
  const app = useDatingApp();
  const [tab, setTab] = useState<'discover' | 'matches' | 'chat' | 'profile'>('discover');
  const [selectedChat, setSelectedChat] = useState<Profile | null>(null);
  const [message, setMessage] = useState('');
  const [bio, setBio] = useState('');
  const [job, setJob] = useState('');
  const [rating, setRating] = useState(0);
  const dragX = useRef(0);
  const current = app.profiles[0];
  const swipeResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12,
    onPanResponderMove: (_, g) => { dragX.current = g.dx; },
    onPanResponderRelease: (_, g) => {
      dragX.current = 0;
      if (g.dx > 80) app.swipe(current, true);
      else if (g.dx < -80) app.swipe(current, false);
    },
  }), [app, current]);

  const title = tab === 'discover' ? '오늘의 인연' : tab === 'matches' ? '서로의 마음' : tab === 'chat' ? '대화' : '내 프로필';
  const send = async () => {
    if (!selectedChat || !message.trim()) return;
    const text = message.trim(); setMessage(''); await app.sendMessage(selectedChat, text);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ExpoStatusBar style="dark" />
      <View style={styles.header}>
        <View><Text style={styles.brand}>dear,</Text><Text style={styles.title}>{title}</Text></View>
        <TouchableOpacity style={styles.headerAvatar} onPress={() => setTab('profile')}><Text style={styles.headerAvatarText}>나</Text></TouchableOpacity>
      </View>

      {tab === 'discover' && <View style={styles.discover}>
        {current ? <>
          <View style={styles.card} {...swipeResponder.panHandlers}>
            <Image source={{ uri: current.photos[0] }} style={styles.hero} />
            <View style={styles.photoCount}><Text style={styles.photoCountText}>▣ 1 / {current.photos.length}</Text></View>
            <View style={styles.cardShade} />
            <View style={styles.cardInfo}>
              <View style={styles.nameRow}><Text style={styles.name}>{current.name}, {current.age}</Text><Text style={styles.rating}>★ {current.rating.toFixed(1)}</Text></View>
              <Text style={styles.subline}>{current.job}  ·  {current.city}</Text>
              <Text style={styles.bio} numberOfLines={3}>{current.bio}</Text>
              <View style={styles.pills}>{current.interests.slice(0, 3).map((x) => <Pill key={x}>{x}</Pill>)}</View>
            </View>
          </View>
          <View style={styles.actions}>
            <TouchableOpacity style={[styles.actionButton, styles.pass]} onPress={() => app.swipe(current, false)}><Text style={styles.passText}>×</Text></TouchableOpacity>
            <Text style={styles.swipeHint}>마음이 가면 오른쪽으로</Text>
            <TouchableOpacity style={[styles.actionButton, styles.like]} onPress={() => app.swipe(current, true)}><Text style={styles.likeText}>♥</Text></TouchableOpacity>
          </View>
        </> : <View style={styles.empty}><Text style={styles.emptyEmoji}>🌷</Text><Text style={styles.emptyTitle}>오늘은 여기까지!</Text><Text style={styles.emptyText}>새로운 인연이 곧 찾아올 거야.</Text><TouchableOpacity onPress={app.resetDiscover} style={styles.primaryButton}><Text style={styles.primaryText}>다시 둘러보기</Text></TouchableOpacity></View>}
      </View>}

      {tab === 'matches' && <ScrollView contentContainerStyle={styles.listContent}>
        <Text style={styles.sectionCaption}>서로 좋아요를 보낸 사람</Text>
        {app.matches.length ? app.matches.map((p) => <TouchableOpacity key={p.id} style={styles.row} onPress={() => { setSelectedChat(p); setTab('chat'); }}><Image source={{ uri: p.photos[0] }} style={styles.rowPhoto} /><View style={styles.rowMain}><Text style={styles.rowName}>{p.name}, {p.age}</Text><Text style={styles.rowSub}>{p.job} · {p.city}</Text></View><Text style={styles.chevron}>›</Text></TouchableOpacity>) : <View style={styles.empty}><Text style={styles.emptyEmoji}>💌</Text><Text style={styles.emptyTitle}>아직 매치가 없어</Text><Text style={styles.emptyText}>마음에 드는 사람에게 좋아요를 보내봐.</Text></View>}
      </ScrollView>}

      {tab === 'chat' && <View style={styles.chatScreen}>
        {selectedChat ? <>
          <View style={styles.chatPerson}><Image source={{ uri: selectedChat.photos[0] }} style={styles.chatAvatar} /><View><Text style={styles.rowName}>{selectedChat.name}</Text><Text style={styles.rowSub}>매치된 인연</Text></View><TouchableOpacity style={styles.rateBtn} onPress={() => Alert.alert('만남 후 별점', '직접 만난 뒤 서로의 경험을 평가해줘. 평가는 익명으로 집계돼.', [{ text: '알겠어' }])}><Text style={styles.rateBtnText}>★ 평가</Text></TouchableOpacity></View>
          <ScrollView style={styles.messages} contentContainerStyle={styles.messageList}>
            <Text style={styles.matchNote}>오늘 새로운 인연과 연결됐어 ✨</Text>
            {app.messages.filter((m) => m.profileId === selectedChat.id).map((m) => <View key={m.id} style={[styles.bubble, m.mine ? styles.myBubble : styles.theirBubble]}><Text style={m.mine ? styles.myBubbleText : styles.theirBubbleText}>{m.body}</Text></View>)}
            {app.messages.every((m) => m.profileId !== selectedChat.id) && <Text style={styles.matchNote}>먼저 인사를 건네볼까? 😊</Text>}
          </ScrollView>
          <View style={styles.composer}><TextInput value={message} onChangeText={setMessage} placeholder="따뜻한 첫마디를 보내봐" placeholderTextColor="#aaa" style={styles.messageInput} onSubmitEditing={send} returnKeyType="send" /><TouchableOpacity onPress={send} style={styles.sendBtn}><Text style={styles.sendText}>↑</Text></TouchableOpacity></View>
        </> : <View style={styles.empty}><Text style={styles.emptyEmoji}>🫶</Text><Text style={styles.emptyTitle}>대화를 시작해봐</Text><Text style={styles.emptyText}>서로 마음이 통하면 여기서 이야기할 수 있어.</Text><TouchableOpacity onPress={() => setTab('matches')}><Text style={styles.link}>매치 확인하기 →</Text></TouchableOpacity></View>}
      </View>}

      {tab === 'profile' && <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}><ScrollView contentContainerStyle={styles.profileForm}>
        <Text style={styles.formHeading}>너를 소개해줘</Text><Text style={styles.formIntro}>사진 두 장과 몇 가지 이야기가 좋은 인연의 시작이야.</Text>
        <Text style={styles.label}>프로필 사진 · 최소 2장</Text><View style={styles.photoGrid}>{app.myProfile.photos.map((photo, i) => <Image key={`${photo}-${i}`} source={{ uri: photo }} style={styles.profilePhoto} />)}<TouchableOpacity style={styles.addPhoto} onPress={app.pickPhoto}><Text style={styles.addPhotoPlus}>＋</Text><Text style={styles.addPhotoText}>사진 추가</Text></TouchableOpacity></View>
        <Text style={styles.label}>직업</Text><TextInput value={job || app.myProfile.job} onChangeText={setJob} placeholder="예: 디자이너" style={styles.input} />
        <Text style={styles.label}>자기소개</Text><TextInput value={bio || app.myProfile.bio} onChangeText={setBio} placeholder="어떤 사람인지 들려줘" multiline style={[styles.input, styles.bioInput]} />
        <Text style={styles.formHint}>프로필 공개에는 사진 2장 이상, 직업, 자기소개가 필요해.</Text>
        <TouchableOpacity style={styles.primaryButton} onPress={() => app.saveMyProfile({ job: job || app.myProfile.job, bio: bio || app.myProfile.bio })}><Text style={styles.primaryText}>프로필 저장</Text></TouchableOpacity>
        <View style={styles.rateCard}><Text style={styles.label}>만남 후 별점 남기기</Text><Text style={styles.formHint}>서로의 경험을 존중하는 비공개 평가야.</Text><View style={styles.stars}>{[1,2,3,4,5].map((n) => <TouchableOpacity key={n} onPress={() => setRating(n)}><Text style={[styles.star, n <= rating && styles.starOn]}>★</Text></TouchableOpacity>)}</View>{rating > 0 && <Text style={styles.formHint}>{rating}점을 선택했어. 매치된 사람의 채팅에서 평가를 남길 수 있어.</Text>}</View>
      </ScrollView></KeyboardAvoidingView>}

      <View style={styles.tabBar}>{([['discover','♡','탐색'],['matches','✦','매치'],['chat','▤','채팅'],['profile','○','프로필']] as const).map(([key, icon, label]) => <TouchableOpacity key={key} onPress={() => { setTab(key); if (key === 'chat') setSelectedChat(null); }} style={styles.tabItem}><Text style={[styles.tabIcon, tab === key && styles.tabActive]}>{icon}</Text><Text style={[styles.tabLabel, tab === key && styles.tabActive]}>{label}{key === 'matches' && app.matches.length > 0 ? ` ${app.matches.length}` : ''}</Text></TouchableOpacity>)}</View>
    </SafeAreaView>
  );
}

export default App;

const styles = StyleSheet.create({
  safe:{flex:1,backgroundColor:'#FFF9F6'}, header:{paddingHorizontal:22,paddingTop:10,paddingBottom:16,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},brand:{fontSize:13,color:coral,fontWeight:'800',letterSpacing:2},title:{fontSize:23,fontWeight:'800',color:'#332B2C',marginTop:2},headerAvatar:{width:40,height:40,borderRadius:20,backgroundColor:'#FCE8E4',alignItems:'center',justifyContent:'center'},headerAvatarText:{color:coral,fontWeight:'800'},discover:{flex:1,paddingHorizontal:18,paddingBottom:8},card:{flex:1,borderRadius:26,overflow:'hidden',backgroundColor:'#EEE',elevation:5},hero:{width:'100%',height:'100%',position:'absolute'},photoCount:{position:'absolute',right:14,top:14,backgroundColor:'rgba(0,0,0,.35)',borderRadius:14,paddingHorizontal:10,paddingVertical:6,zIndex:2},photoCountText:{color:'white',fontWeight:'700',fontSize:12},cardShade:{position:'absolute',bottom:0,left:0,right:0,height:'52%',backgroundColor:'rgba(0,0,0,.54)'},cardInfo:{position:'absolute',bottom:20,left:20,right:20},nameRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},name:{fontSize:29,fontWeight:'800',color:'white'},rating:{color:'#FFE49A',fontWeight:'800',fontSize:15},subline:{color:'white',fontSize:15,marginTop:4,fontWeight:'600'},bio:{color:'white',fontSize:14,lineHeight:20,marginTop:12},pills:{flexDirection:'row',gap:7,marginTop:12},pill:{paddingHorizontal:10,paddingVertical:6,backgroundColor:'rgba(255,255,255,.22)',borderRadius:20},pillText:{color:'white',fontSize:12,fontWeight:'600'},actions:{height:78,alignItems:'center',justifyContent:'space-between',flexDirection:'row',paddingHorizontal:22},actionButton:{width:54,height:54,borderRadius:27,alignItems:'center',justifyContent:'center',backgroundColor:'white',elevation:4},pass:{borderWidth:1,borderColor:'#EEE'},like:{backgroundColor:coral},passText:{fontSize:34,color:'#999',lineHeight:38},likeText:{fontSize:24,color:'white'},swipeHint:{color:'#A49A98',fontSize:12},tabBar:{height:68,backgroundColor:'white',borderTopWidth:1,borderColor:'#F1EAE8',flexDirection:'row',justifyContent:'space-around',alignItems:'center',paddingBottom:4},tabItem:{alignItems:'center',justifyContent:'center',minWidth:60},tabIcon:{fontSize:21,color:'#B7ACAA'},tabLabel:{fontSize:11,color:'#B7ACAA',marginTop:3,fontWeight:'600'},tabActive:{color:coral},listContent:{padding:20,paddingBottom:35},sectionCaption:{fontSize:13,color:'#9B8D89',marginBottom:14},row:{backgroundColor:'white',borderRadius:18,padding:12,flexDirection:'row',alignItems:'center',marginBottom:10},rowPhoto:{width:56,height:56,borderRadius:18,backgroundColor:'#F2E6E2'},rowMain:{flex:1,marginLeft:12},rowName:{fontSize:16,fontWeight:'800',color:'#332B2C'},rowSub:{fontSize:12,color:'#958986',marginTop:4},chevron:{fontSize:28,color:'#C5B8B4',paddingHorizontal:6},empty:{flex:1,alignItems:'center',justifyContent:'center',padding:35},emptyEmoji:{fontSize:40,marginBottom:14},emptyTitle:{fontSize:20,fontWeight:'800',color:'#3B3030'},emptyText:{fontSize:14,color:'#958986',textAlign:'center',marginTop:8,lineHeight:21},primaryButton:{backgroundColor:coral,borderRadius:14,alignItems:'center',justifyContent:'center',paddingVertical:15,marginTop:18},primaryText:{color:'white',fontSize:15,fontWeight:'800'},chatScreen:{flex:1,paddingHorizontal:16},chatPerson:{backgroundColor:'white',padding:12,borderRadius:18,flexDirection:'row',alignItems:'center'},chatAvatar:{width:44,height:44,borderRadius:16,marginRight:10},rateBtn:{marginLeft:'auto',backgroundColor:'#FFF2D4',paddingHorizontal:12,paddingVertical:8,borderRadius:12},rateBtnText:{color:'#A87916',fontWeight:'700',fontSize:12},messages:{flex:1},messageList:{paddingVertical:20,gap:10},matchNote:{textAlign:'center',color:'#AA9D99',fontSize:12,marginVertical:8},bubble:{maxWidth:'78%',borderRadius:18,paddingHorizontal:14,paddingVertical:11},myBubble:{alignSelf:'flex-end',backgroundColor:coral,borderBottomRightRadius:5},theirBubble:{alignSelf:'flex-start',backgroundColor:'white',borderBottomLeftRadius:5},myBubbleText:{color:'white',fontSize:14},theirBubbleText:{color:'#413838',fontSize:14},composer:{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:10},messageInput:{flex:1,height:48,backgroundColor:'white',borderRadius:24,paddingHorizontal:17,color:'#3A3030'},sendBtn:{width:44,height:44,borderRadius:22,backgroundColor:coral,alignItems:'center',justifyContent:'center'},sendText:{color:'white',fontSize:22,fontWeight:'800'},link:{color:coral,fontWeight:'700',marginTop:18},profileForm:{padding:20,paddingBottom:40},formHeading:{fontSize:23,fontWeight:'800',color:'#332B2C'},formIntro:{color:'#958986',fontSize:13,marginTop:6,marginBottom:20},label:{fontWeight:'800',color:'#514544',marginTop:18,marginBottom:9,fontSize:14},photoGrid:{flexDirection:'row',gap:9,flexWrap:'wrap'},profilePhoto:{width:78,height:94,borderRadius:16,backgroundColor:'#EEE'},addPhoto:{width:78,height:94,borderRadius:16,borderWidth:1,borderColor:'#E7D9D5',borderStyle:'dashed',alignItems:'center',justifyContent:'center',backgroundColor:'white'},addPhotoPlus:{fontSize:24,color:coral},addPhotoText:{fontSize:11,color:'#9B8D89',marginTop:3},input:{backgroundColor:'white',borderRadius:14,paddingHorizontal:14,paddingVertical:13,color:'#332B2C',borderWidth:1,borderColor:'#F0E8E5'},bioInput:{minHeight:100,textAlignVertical:'top'},formHint:{fontSize:12,color:'#A0928E',lineHeight:18,marginTop:8},rateCard:{marginTop:22,backgroundColor:'white',padding:16,borderRadius:18},stars:{flexDirection:'row',gap:8,marginTop:8},star:{fontSize:29,color:'#E8DDDA'},starOn:{color:'#F2B844'},
});
