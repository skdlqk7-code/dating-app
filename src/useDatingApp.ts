import { useCallback, useEffect, useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { showMessage } from './feedback';
import { decode } from 'base64-arraybuffer';
import type { ChatMessage, Profile } from './types';
import { isSupabaseConfigured, supabase } from './supabase';

const demoProfiles: Profile[] = [
  { id:'demo-1', name:'서연', age:27, city:'서울 성수동', job:'브랜드 디자이너', bio:'새로운 카페를 찾아다니고, 주말엔 전시 보러 가는 걸 좋아해요. 편안하게 대화하며 서로의 일상을 나누고 싶어요.', photos:['https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=1000&q=85','https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=800&q=80'], interests:['전시 관람','카페','산책'], rating:4.8 },
  { id:'demo-2', name:'지훈', age:29, city:'서울 마포구', job:'프로덕트 매니저', bio:'퇴근 후 러닝하고 맛있는 식당을 찾아요. 소소한 얘기도 잘 들어주는 다정한 사람이 되고 싶습니다.', photos:['https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=1000&q=85','https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=800&q=80'], interests:['러닝','맛집','여행'], rating:4.9 },
  { id:'demo-3', name:'민지', age:26, city:'서울 용산구', job:'초등학교 교사', bio:'책과 강아지를 좋아하고, 한강 피크닉도 좋아해요. 서로 배려하는 관계를 천천히 만들어가고 싶어요.', photos:['https://images.unsplash.com/photo-1529139574466-a303027c1d8b?w=1000&q=85','https://images.unsplash.com/photo-1524250502761-1ac6f2e30d43?w=800&q=80'], interests:['독서','반려견','피크닉'], rating:4.7 },
];

const myId = 'demo-me';
const initialMe: Profile = { id:myId, name:'', age:0, city:'', job:'', bio:'', photos:[], interests:[], rating:0 };
const getEmailRedirectTo = () => Platform.OS === 'web' ? window.location.origin : undefined;

export function useDatingApp() {
  const [profiles, setProfiles] = useState<Profile[]>(isSupabaseConfigured ? [] : demoProfiles);
  const [profilesLoading, setProfilesLoading] = useState(isSupabaseConfigured);
  const [matches, setMatches] = useState<Profile[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [myProfile, setMyProfile] = useState<Profile>(initialMe);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [authInitialized, setAuthInitialized] = useState(!isSupabaseConfigured);
  const [profileRefreshKey, setProfileRefreshKey] = useState(0);
  const pendingPhotoData = useRef(new Map<string, string>());

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let active = true;
    client.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setAuthInitialized(true);
        setProfilesLoading(false);
        showMessage('로그인 상태 확인 실패', error.message);
        return;
      }
      setUserEmail(data.session?.user.email ?? null);
      setAuthUserId(data.session?.user.id ?? null);
      setProfilesLoading(Boolean(data.session?.user));
      if (!data.session?.user) setProfiles([]);
      setAuthInitialized(true);
    });
    const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
      setAuthInitialized(true);
      setUserEmail(session?.user.email ?? null);
      setAuthUserId(session?.user.id ?? null);
      setProfilesLoading(Boolean(session?.user));
      if (!session?.user) { setProfiles([]); setMatches([]); setMyProfile(initialMe); return; }
      const userId = session.user.id;
      void (async () => {
        const { data: own } = await client.from('profiles').select('id,display_name,age,city,job,bio,photos,interests,rating').eq('id', userId).maybeSingle();
        if (own) setMyProfile({ id:own.id, name:own.display_name, age:own.age, city:own.city, job:own.job, bio:own.bio, photos:own.photos ?? [], interests:own.interests ?? [], rating:Number(own.rating ?? 0) });
        const { data: rows } = await client.from('matches').select('user_a,user_b').or(`user_a.eq.${userId},user_b.eq.${userId}`);
        const ids = (rows ?? []).map((row: any) => row.user_a === userId ? row.user_b : row.user_a);
        if (!ids.length) { setMatches([]); return; }
        const { data: people } = await client.from('profiles').select('id,display_name,age,city,job,bio,photos,interests,rating').in('id', ids);
        setMatches((people ?? []).map((row: any) => ({ id:row.id, name:row.display_name, age:row.age, city:row.city, job:row.job, bio:row.bio, photos:row.photos ?? [], interests:row.interests ?? [], rating:Number(row.rating ?? 0) })));
      })();
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!supabase || !authInitialized || !authUserId) return;
    const client = supabase;
    let active = true;
    void (async () => {
      const { data, error } = await client.from('profiles').select('id, display_name, age, city, job, bio, photos, interests, rating');
      if (!active) return;
      if (error) {
        setProfiles([]);
        setProfilesLoading(false);
        showMessage('프로필을 불러오지 못했어', error.message);
        return;
      }
      const mapped = (data ?? []).map((row: any) => ({ id:row.id, name:row.display_name, age:row.age, city:row.city, job:row.job, bio:row.bio, photos:row.photos ?? [], interests:row.interests ?? [], rating:Number(row.rating ?? 0) }));
      setProfiles(mapped.filter((profile: Profile) => profile.id !== authUserId));
      setProfilesLoading(false);
    })().catch((error: unknown) => {
      if (!active) return;
      setProfiles([]);
      setProfilesLoading(false);
      showMessage('프로필을 불러오지 못했어', error instanceof Error ? error.message : String(error));
    });
    return () => { active = false; };
  }, [authInitialized, authUserId, profileRefreshKey]);

  const swipe = useCallback(async (profile: Profile | null, like: boolean) => {
    if (!profile) return;
    if (isSupabaseConfigured && supabase) {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) { showMessage('로그인 상태 확인 실패', userError.message); return; }
      if (!user) { showMessage('로그인해줘', '사람을 선택하려면 먼저 프로필 탭에서 로그인하거나 가입해줘.'); return; }
      setProfiles((list) => list.filter((p) => p.id !== profile.id));
      const { error } = await supabase.from('swipes').upsert({ swiper_id:user.id, target_id:profile.id, liked:like }, { onConflict:'swiper_id,target_id' });
      if (error) { showMessage('선택을 저장하지 못했어', error.message); setProfiles((list) => [profile, ...list]); return; }
      if (like) {
        const { data: matched, error: matchError } = await supabase.rpc('create_match_if_mutual', { other_user:profile.id });
        if (matchError) {
          showMessage('매치를 확인하지 못했어', matchError.message);
          setProfiles((list) => [profile, ...list]);
          return;
        }
        if (matched) {
          setMatches((list) => list.some((p) => p.id === profile.id) ? list : [...list, profile]);
          showMessage('서로의 마음이 통했어!', `${profile.name}님과 매치됐어. 지금 인사해볼까?`);
        }
      }
    } else if (like && profile.id === 'demo-1') {
      setProfiles((list) => list.filter((p) => p.id !== profile.id));
      setMatches((list) => [...list, profile]);
      showMessage('서로의 마음이 통했어!', `${profile.name}님과 매치됐어. 채팅에서 인사해봐 💌`);
    } else setProfiles((list) => list.filter((p) => p.id !== profile.id));
  }, []);

  const sendMessage = useCallback(async (profile: Profile, body: string) => {
    const local: ChatMessage = { id:`${Date.now()}`, profileId:profile.id, body, mine:true, createdAt:new Date().toISOString() };
    setMessages((list) => [...list, local]);
    if (supabase) {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: match } = user ? await supabase.from('matches').select('id').or(`and(user_a.eq.${user.id},user_b.eq.${profile.id}),and(user_a.eq.${profile.id},user_b.eq.${user.id})`).maybeSingle() : { data:null };
      if (user && match) await supabase.from('messages').insert({ match_id:match.id, sender_id:user.id, body });
    }
  }, []);

  const loadConversation = useCallback(async (profile: Profile) => {
    if (!supabase) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data: match } = await supabase.from('matches').select('id').or(`and(user_a.eq.${user.id},user_b.eq.${profile.id}),and(user_a.eq.${profile.id},user_b.eq.${user.id})`).maybeSingle();
    if (!match) return;
    const { data } = await supabase.from('messages').select('id,sender_id,body,created_at').eq('match_id', match.id).order('created_at');
    setMessages((data ?? []).map((row: any) => ({ id:row.id, profileId:profile.id, body:row.body, mine:row.sender_id === user.id, createdAt:row.created_at })));
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const channel = supabase.channel('dating-messages').on('postgres_changes', { event:'INSERT', schema:'public', table:'messages' }, (payload) => {
      const row = payload.new as any;
      void supabase?.auth.getUser().then(({ data: { user } }) => {
        if (row.sender_id !== user?.id) setMessages((list) => [...list, { id:row.id, profileId:row.sender_id, body:row.body, mine:false, createdAt:row.created_at }]);
      });
    }).subscribe();
    return () => { void supabase?.removeChannel(channel); };
  }, []);

  const pickPhoto = useCallback(async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { showMessage('사진 접근 권한', '프로필 사진을 추가하려면 사진 보관함 접근을 허용해줘.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes:['images'],
      allowsMultipleSelection:true,
      quality:0.8,
      base64:true,
    });
    if (!result.canceled && result.assets.length) {
      const selectedAssets = result.assets.map((asset) => asset.base64 ? { uri:asset.uri, base64:asset.base64 } : null);
      if (selectedAssets.some((asset) => asset === null)) {
        showMessage('사진을 읽지 못했어', '다른 사진을 선택해 다시 시도해줘.');
        return;
      }
      const assetsWithBase64 = selectedAssets.filter((asset): asset is { uri:string; base64:string } => asset !== null);
      const newAssets = assetsWithBase64.filter((asset) => !myProfile.photos.includes(asset.uri));
      for (const asset of newAssets) pendingPhotoData.current.set(asset.uri, asset.base64);
      setMyProfile((p) => ({ ...p, photos:[...p.photos, ...newAssets.map((asset) => asset.uri)] }));
    }
  }, [myProfile.photos]);

  const removePhoto = useCallback((photo: string) => {
    pendingPhotoData.current.delete(photo);
    setMyProfile((p) => ({ ...p, photos:p.photos.filter((item) => item !== photo) }));
  }, []);

  const saveMyProfile = useCallback(async (updates: Partial<Profile>) => {
    const next = { ...myProfile, ...updates };
    if (next.photos.length < 2 || !next.job.trim() || !next.bio.trim() || !next.name.trim() || !Number.isInteger(next.age) || next.age < 19 || !next.city.trim()) {
      showMessage('프로필을 더 채워줘', '만 19세 이상이어야 하고, 닉네임·활동 지역·사진 2장·직업·자기소개를 입력해야 저장할 수 있어.'); return;
    }
    if (supabase) {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { showMessage('로그인해줘', '프로필을 저장하려면 먼저 로그인하거나 가입해줘.'); return; }
    }
    if (supabase) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const photos: string[] = [];
        for (const [i, uri] of next.photos.entries()) {
          if (uri.startsWith('http')) { photos.push(uri); continue; }
          const base64 = pendingPhotoData.current.get(uri);
          if (!base64) {
            showMessage('사진을 다시 선택해줘', '이전에 선택한 사진을 읽을 수 없어. 사진 목록에서 지운 뒤 다시 추가해줘.');
            return;
          }
          const path = `${user.id}/${Date.now()}-${i}.jpg`;
          const { error } = await supabase.storage.from('profile-photos').upload(path, decode(base64), { contentType:'image/jpeg', upsert:true });
          if (error) { showMessage('사진 업로드 실패', error.message); return; }
          const { data } = supabase.storage.from('profile-photos').getPublicUrl(path); photos.push(data.publicUrl);
        }
        const { error } = await supabase.from('profiles').upsert({ id:user.id, display_name:next.name, age:next.age, city:next.city, job:next.job, bio:next.bio, photos, interests:next.interests });
        if (error) { showMessage('프로필 저장 실패', error.message); return; }
        for (const uri of next.photos) pendingPhotoData.current.delete(uri);
        setMyProfile({ ...next, photos });
      }
    } else setMyProfile(next);
    showMessage('저장했어', '프로필이 업데이트됐어.');
  }, [myProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) { showMessage('Supabase 설정 필요', '먼저 .env.local에 Supabase 주소와 공개 키를 넣어줘.'); return; }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error?.message.toLowerCase().includes('email not confirmed')) {
      showMessage('이메일 확인이 필요해', '받은 인증 메일의 링크를 눌러 확인해줘. 메일을 못 찾으면 아래에서 인증 메일을 다시 보낼 수 있어.');
    } else if (error) showMessage('로그인 실패', error.message);
    else showMessage('로그인했어', '다시 만나서 반가워!');
  }, []);
  const signUp = useCallback(async (email: string, password: string) => {
    if (!supabase) { showMessage('Supabase 설정 필요', '먼저 .env.local에 Supabase 주소와 공개 키를 넣어줘.'); return; }
    const emailRedirectTo = getEmailRedirectTo();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: emailRedirectTo ? { emailRedirectTo } : undefined,
    });
    if (error) showMessage('가입 실패', error.message);
    else if (data.session) showMessage('가입 완료', '바로 로그인됐어. 프로필을 작성해줘!');
    else showMessage('인증 메일을 보냈어', '이메일의 확인 링크를 눌러줘. 돌아오면 로그인 상태로 이어질 거야.');
  }, []);
  const resendConfirmation = useCallback(async (email: string) => {
    if (!supabase) { showMessage('Supabase 설정 필요', '먼저 Supabase 연결을 확인해줘.'); return; }
    if (!email) { showMessage('이메일을 입력해줘', '인증 메일을 받을 이메일 주소를 입력해줘.'); return; }
    const emailRedirectTo = getEmailRedirectTo();
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: emailRedirectTo ? { emailRedirectTo } : undefined,
    });
    if (error) showMessage('인증 메일을 보내지 못했어', error.message);
    else showMessage('인증 메일을 다시 보냈어', '새 메일의 확인 링크를 눌러줘.');
  }, []);
  const signOut = useCallback(async () => { await supabase?.auth.signOut(); }, []);

  const submitRating = useCallback(async (profile: Profile, stars: number) => {
    if (!supabase) { showMessage('데모 별점', `${profile.name}님에게 ${stars}점을 남겼어. Supabase를 연결하면 평가가 저장돼.`); return; }
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { showMessage('로그인 필요', '별점을 남기려면 먼저 로그인해줘.'); return; }
    const { data: match, error: matchError } = await supabase.from('matches').select('id').or(`and(user_a.eq.${user.id},user_b.eq.${profile.id}),and(user_a.eq.${profile.id},user_b.eq.${user.id})`).maybeSingle();
    if (matchError || !match) { showMessage('매치를 찾을 수 없어', '서로 매치된 사용자만 평가할 수 있어.'); return; }
    const { error } = await supabase.from('ratings').insert({ match_id:match.id, reviewer_id:user.id, reviewee_id:profile.id, stars });
    if (error) showMessage('평가 저장 실패', error.message); else showMessage('평가를 저장했어', '서로의 평가가 제출되면 별점에 반영돼.');
  }, []);

  const resetDiscover = useCallback(() => {
    if (isSupabaseConfigured) {
      if (authUserId) {
        setProfilesLoading(true);
        setProfileRefreshKey((key) => key + 1);
      }
      return;
    }
    setProfiles(demoProfiles);
  }, [authUserId]);
  return { profiles, profilesLoading, isDemoMode:!isSupabaseConfigured, isSignedIn:Boolean(authUserId), matches, messages, myProfile, userEmail, swipe, sendMessage, loadConversation, pickPhoto, removePhoto, saveMyProfile, resetDiscover, signIn, signUp, resendConfirmation, signOut, submitRating };
}
