export type ProfileField = "skills" | "interests" | "experiences" | "goals";

export interface ExtractedProfileDelta {
  skills: string[];
  interests: string[];
  experiences: string[];
  goals: string[];
  droppedItems: string[];
}

export interface StudentProfile {
  id: string;
  skills: string[];
  interests: string[];
  experiences: string[];
  goals: string[];
  updatedAt: string;
}

export interface ChangeLogEntry {
  id: number;
  studentId: string;
  noteText: string;
  added: Record<ProfileField, string[]>;
  removed: Record<ProfileField, string[]>;
  extractorSource: "gemini" | "fallback";
  createdAt: string;
}

export interface StudentProfileResponse {
  profile: StudentProfile;
  recentChanges: ChangeLogEntry[];
}