export type PropertyCategory =
  | 'Apartment'
  | 'Villa'
  | 'Penthouse'
  | 'Row House'
  | 'Studio'
  | 'Heritage Home';

export type FurnishingType = 'Fully Furnished' | 'Semi-Furnished' | 'Unfurnished';

export type VerificationStatus =
  | 'RERA & Title Verified'
  | 'Document Verified'
  | 'Pending Review';

export type UserRole = 'buyer' | 'seller' | 'agent' | 'employee' | 'admin';

export type ListingStatus = 'Active' | 'Under Review' | 'Sold' | 'Draft';

export interface PropertyContact {
  id: string;
  name: string;
  role: 'Owner' | 'Partner Agent';
  agency?: string;
  verified: boolean;
  phone: string;
  email: string;
  responseTime: string;
  listingsCount: number;
}

export interface Property {
  id: string;
  slug: string;
  title: string;
  city: string;
  locality: string;
  address: string;
  category: PropertyCategory;
  bedrooms: number;
  bathrooms: number;
  areaSqFt: number;
  priceInr: number;
  pricePerSqFt: number;
  furnishing: FurnishingType;
  verification: VerificationStatus;
  reraId?: string;
  images: string[];
  description: string;
  highlights: string[];
  amenities: string[];
  facing: string;
  floorInfo: string;
  ageYears: number;
  parkingSpots: number;
  coordinates: {
    lat: number;
    lng: number;
  };
  listedBy: PropertyContact;
  isFeatured?: boolean;
  createdAt: string;
  status: ListingStatus;
  isFixture: true;
}

export interface CitySummary {
  name: string;
  state: string;
  propertyCount: number;
  startingPriceInr: number;
  tagline: string;
  image: string;
}

export interface SearchFilters {
  city?: string;
  locality?: string;
  minBudget?: number;
  maxBudget?: number;
  category?: PropertyCategory | '';
  bedrooms?: number | '';
  bathrooms?: number | '';
  minArea?: number;
  maxArea?: number;
  furnishing?: FurnishingType | '';
  amenities?: string[];
  sortBy?: 'featured' | 'price-asc' | 'price-desc' | 'area-desc' | 'newest';
  page?: number;
  pageSize?: number;
}

export interface PaginatedProperties {
  items: Property[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  sourceMode: 'api' | 'fixture';
}

export interface Inquiry {
  id: string;
  propertyId: string;
  propertyTitle: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  message: string;
  createdAt: string;
  status: 'New' | 'Responded' | 'Archived';
}

export interface VisitRequest {
  id: string;
  propertyId: string;
  propertyTitle: string;
  city: string;
  locality: string;
  visitorName: string;
  visitorPhone: string;
  preferredDate: string;
  preferredSlot: 'Morning (10 AM - 12 PM)' | 'Afternoon (2 PM - 4 PM)' | 'Evening (4:30 PM - 6:30 PM)';
  visitType: 'In-Person Tour' | 'Live Video Walkthrough';
  status: 'Confirmed' | 'Pending' | 'Completed' | 'Cancelled';
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  city: string;
  agencyName?: string;
  reraLicense?: string;
  verified: boolean;
}

export type InquiryType =
  | 'Schedule a Site Visit'
  | 'Request Price Breakdown'
  | 'Ask a Question'
  | 'Ready to Make an Offer';

export type FinancingStatus = 'Self-Funded' | 'Home Loan Required';

export type LeadStatus =
  | 'New'
  | 'Contacted'
  | 'Site Visit Scheduled'
  | 'Negotiating'
  | 'Closed'
  | 'Not Interested';

export type CommentKind = 'Note' | 'Call Summary' | 'Follow-up';

export interface InquiryConfirmation {
  id: string;
  referenceId: string;
  confirmationToken?: string;
  propertyId: string;
  propertyTitle: string;
  inquiryType: InquiryType;
  submittedAt: string;
}

export interface LeadInquiry {
  id: string;
  referenceId: string;
  propertyId: string;
  propertyTitle: string;
  listedPrice: number;
  propertyUrl: string;
  propertyImage: string;
  propertyLocation: string;
  propertyOwnerId?: string | null;
  buyerName: string;
  buyerPhone: string;
  buyerEmail?: string | null;
  inquiryType: InquiryType;
  preferredDateTime?: string | null;
  financingStatus: FinancingStatus;
  notes?: string | null;
  leadStatus: LeadStatus;
  assignedEmployeeId?: string | null;
  assignedEmployeeName?: string | null;
  assignedEmployeeEmail?: string | null;
  createdAt: string;
  updatedAt: string;
  archivedAt?: string | null;
  commentCount?: number;
  nextFollowupDate?: string | null;
}

export interface LeadComment {
  id: string;
  inquiryId: string;
  authorUserId: string;
  authorName: string;
  authorRole: UserRole;
  commentText: string;
  commentKind: CommentKind;
  nextFollowupDate?: string | null;
  createdAt: string;
}

export interface LeadActivity {
  id: string;
  inquiryId: string;
  actorUserId?: string | null;
  actorName: string;
  actorRole: string;
  actionType: string;
  previousValue?: string | null;
  newValue?: string | null;
  createdAt: string;
}

export interface EmployeeStat {
  employeeId: string;
  name: string;
  city: string;
  totalAssigned: number;
  newCount: number;
  siteVisitsScheduled: number;
  negotiating: number;
  closedConverted: number;
  conversionRate: number;
}

export interface LeadStats {
  totalInquiries: number;
  newToday: number;
  siteVisitsScheduled: number;
  closedConverted: number;
  unassignedCount: number;
  myAssignedCount?: number;
  byStatus: Record<LeadStatus, number>;
  employeeStats?: EmployeeStat[];
}

export interface EmployeeSummary {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  department: string;
}

export interface LeadFilters {
  search?: string;
  status?: LeadStatus | 'all';
  inquiryType?: InquiryType | 'all';
  propertyId?: string;
  assignedEmployeeId?: string;
  dateFrom?: string;
  dateTo?: string;
  includeArchived?: boolean;
  sortBy?: 'createdAt' | 'updatedAt' | 'listedPrice' | 'leadStatus' | 'buyerName';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface PaginatedLeads {
  items: LeadInquiry[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
