export interface Inspiration {
  id: string;
  image_url: string;
  storage_path: string;
  ai_tags: string[];
  custom_tags: string[];
  setup_note: string;
  created_at: string;
}

export interface Project {
  id: string;
  title: string;
  client_name: string;
  shoot_date: string | null;
  location: string;
  notes: string;
  created_at: string;
}

export interface ProjectShot {
  id: string;
  project_id: string;
  inspiration_id: string;
  is_taken: boolean;
  shot_note: string;
  sort_order: number;
  created_at: string;
  inspirations?: Inspiration;
}