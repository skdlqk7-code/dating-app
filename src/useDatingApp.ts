import { useCallback, useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';
import type { ChatMessage, Profile } from './types';
import { isSupabaseConfigured, supabase } from './supabase';

const demoProfiles: Profile[] = [
  { id:'demo-1', name:'서연', age:27, city:'서울 성수동', job:'브랜드 디자이너', bio:'새로운 카페를 찾아다니고, 주말엔 전시 보러 가는 걸 좋아해요. 편안하게 대화하며 서로의 일상을 나누고 싶어요.', photos:['https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=1000&q=85','https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=800&q=80'], interests:['전시 관람','카페','산책'], rating:4.8 },
  { id:'demo-2', name:'지훈', age:29, city:'서울 마포구', job:'프로덕트 매니저', bio:'퇴근 후 러닝하고 맛있는 식당을 찾아요. 소소한 얘기도 잘 들어주는 다정한 사람이 되고 싶습니다.', photos:['https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=1000&q=85','https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=800&q=80'], interests:['러닝','맛집','여행'], rating:4.9 },
  { id:'demo-3', name:'민지', age:26, city:'서울 용산구', job:'초등학교 교사', bio:'책과 강아지를 좋아하고, 한강 피크닉도 좋아해요. 서로 배려하는 관계를 천천히 만들어가고 싶어요.', photos:['https://images.unsplash.com/photo-1529139574466-a303027c1d8b?w=1000&q=85','https://images.unsplash.com/photo-1524250502761-1ac6f2e30d43?w=800&q=80'], interests:['독서','반려견','피크닉'], rating:4.7 },
];

const myId = 'demo-me';
const initialMe: Profile = { id:myId, name:'나', age:28, city:'서울', job:'직업을 입력해줘', bio:'자기소개를 작성해줘', photos:['https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=500&q=80'], interests:['산책'], rating:5 };

export function useDatingApp() {
  const [profiles, setProfiles] = useState<Profile[]>(demoProfiles);
  const [matches, setMatches] = useState<Profile[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [myProfile, setMyProfile] = useState<Profile>(initialMe);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.from('profiles').select('id, display_name, age, city, job, bio, photos, interests, rating').then(({ data }) => {
      if (!active || !data?.length) return;
      setProfiles(data.map((row: any) => ({ id:row.id, name:row.display_name, age:row.age, city:row.city, job:row.job, bio:row.bio, photos:row.photos ?? [], interests:row.interests ?? [], rating:Number(row.rating ?? 0) })));
    });
    return () => { active = false; };
  }, []);

  const swipe = useCallback(async (profile: Profile | null, like: boolean) => {
    if (!profile) return;
    setProfiles((list) => list.filter((p) => p.id !== profile.id));
    if (isSupabaseConfigured && supabase) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        await supabase.from('swipes').upsert({ swiper_id:user.id, target_id:profile.id, liked:like }, { onConflict:'swiper_id,target_id' });
        if (like) {
          const { data: mutual } = await supabase.from('swipes').select('id').eq('swiper_id', profile.id).eq('target_id', user.id).eq('liked', true).maybeSingle();
          if (mutual) {
            await supabase.from('matches').upsert({ user_a:user.id, user_b:profile.id }, { onConflict:'user_a,user_b' });
            setMatches((list) => list.some((p) => p.id === profile.id) ? list : [...list, profile]);
            Alert.alert('서로의 마음이 통했어!', `${profile.name}님과 매치됐어. 지금 인사해볼까?`);
          }
        }
      }
    } else if (like && profile.id === 'demo-1') {
      setMatches((list) => [...list, profile]);
      Alert.alert('서로의 마음이 통했어!', `${profile.name}님과 매치됐어. 채팅에서 인사해봐 💌`);
    }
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

  useEffect(() => {
    if (!supabase) return;
    const channel = supabase.channel('dating-messages').on('postgres_changes', { event:'INSERT', schema:'public', table:'messages' }, (payload) => {
      const row = payload.new as any;
      setMessages((list) => [...list, { id:row.id, profileId:row.match_id, body:row.body, mine:false, createdAt:row.created_at }]);
    }).subscribe();
    return () => { void supabase?.removeChannel(channel); };
  }, []);

  const pickPhoto = useCallback(async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { Alert.alert('사진 접근 권한', '프로필 사진을 추가하려면 사진 보관함 접근을 허용해줘.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes:['images'], allowsEditing:true, quality:0.8 });
    if (!result.canceled && result.assets[0]) setMyProfile((p) => ({ ...p, photos:[...p.photos, result.assets[0].uri] }));
  }, []);

  const saveMyProfile = useCallback(async (updates: Partial<Profile>) => {
    const next = { ...myProfile, ...updates };
    if (next.photos.length < 2 || !next.job.trim() || !next.bio.trim()) {
      Alert.alert('프로필을 더 채워줘', '사진 2장 이상, 직업, 자기소개가 있어야 저장할 수 있어.'); return;
    }
    setMyProfile(next);
    if (supabase) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) await supabase.from('profiles').upsert({ id:user.id, display_name:next.name, age:next.age, city:next.city, job:next.job, bio:next.bio, photos:next.photos, interests:next.interests });
    }
    Alert.alert('저장했어', '프로필이 업데이트됐어.');
  }, [myProfile]);

  const resetDiscover = useCallback(() => setProfiles(demoProfiles), []);
  return { profiles, matches, messages, myProfile, swipe, sendMessage, pickPhoto, saveMyProfile, resetDiscover };
}
