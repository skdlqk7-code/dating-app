export type Profile = {
  id: string;
  name: string;
  age: number;
  city: string;
  job: string;
  bio: string;
  photos: string[];
  interests: string[];
  rating: number;
};

export type ChatMessage = { id: string; profileId: string; body: string; mine: boolean; createdAt: string };
