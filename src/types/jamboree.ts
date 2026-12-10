export type EventCategory = 'Sports' | 'Clubs' | 'Competitions' | 'Arts' | 'Academic';

export type EventStatus = 'published' | 'pending' | 'archived';

export type StudentGrade =
  | '7th Grade'
  | '8th Grade'
  | '9th Grade'
  | '10th Grade'
  | '11th Grade'
  | '12th Grade';

export type GradeLevel = StudentGrade | 'Staff / Advisor';

export interface CampusEvent {
  id: string;
  title: string;
  category: EventCategory;
  dateISO: string;
  timeLabel: string;
  location: string;
  shortDescription: string;
  fullDetails: string;
  organizer: string;
  gradeScope: string;
  imageKey: string;
  capacity: number;
  rsvpCount: number;
  status: EventStatus;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  isLocalSeed?: boolean;
}

export interface RegistrationFormInput {
  fullName: string;
  email: string;
  grade: StudentGrade | '';
}

export interface EventRsvp {
  eventId: string;
  userId: string;
  eventTitle: string;
  category: EventCategory;
  dateISO: string;
  timeLabel: string;
  location: string;
  registrantName: string;
  registrantEmail: string;
  registrantGrade: StudentGrade;
  emailHash?: string;
  createdAt?: unknown;
}

export interface EventAttendee {
  eventId: string;
  userId: string;
  registrantName: string;
  registrantEmail: string;
  registrantGrade: StudentGrade;
  emailHash: string;
  createdAt?: unknown;
  isLocalPreview?: boolean;
}

export interface PublicProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  gradeLevel: GradeLevel;
}

export type ActiveTab = 'discover' | 'calendar' | 'schedule' | 'manage';
