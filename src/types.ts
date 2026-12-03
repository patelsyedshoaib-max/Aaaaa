export interface Customer {
  id: string;
  full_name: string;
  mobile_number: string;
  created_at: string;
}

export interface StampCard {
  id: string;
  customer_id: string;
  card_number: string;
  cycle_number: number;
  stamp_count: number;
  stamp_limit: number;
  status: 'active' | 'completed' | 'reset';
  created_at: string;
  completed_at: string | null;
  updated_at: string;
}

export interface StampHistoryItem {
  id: string;
  card_id: string;
  customer_id: string;
  admin_id: string;
  admin_name: string;
  cycle_number: number;
  stamp_number: number;
  note: string;
  created_at: string;
}

export interface RewardItem {
  id: string;
  card_id: string;
  customer_id: string;
  cycle_number: number;
  reward_title: string;
  status: 'available' | 'redeemed';
  earned_at: string;
  redeemed_at: string | null;
  redeemed_by_admin_id: string | null;
  redeemed_by_admin_name: string | null;
}

export interface CustomerProfile {
  customer: Customer;
  currentCard: StampCard | null;
  completedCards: StampCard[];
  allCards: StampCard[];
  stampHistory: StampHistoryItem[];
  rewards: RewardItem[];
  totalStampsLifetime: number;
}

export interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  role?: string;
}

export interface AdminStats {
  totalCustomers: number;
  totalActiveCards: number;
  totalStampsGiven: number;
  totalCompletedCards: number;
  totalRewardsRedeemed: number;
  todaysNewCustomers: number;
}

export interface AdminCustomerListItem {
  id: string;
  full_name: string;
  mobile_number: string;
  created_at: string;
  card_id: string | null;
  card_number: string | null;
  cycle_number: number | null;
  stamp_count: number | null;
  stamp_limit: number | null;
  card_status: 'active' | 'completed' | 'reset' | null;
  available_rewards: number;
  completed_cycles: number;
}

export interface ActivityLogItem {
  id: string;
  admin_id: string;
  admin_name: string;
  customer_id: string | null;
  customer_name: string | null;
  action_type:
    | 'ADD_STAMP'
    | 'INCREASE_LIMIT'
    | 'CLEAR_STAMP'
    | 'REDEEM_REWARD'
    | 'START_NEXT_CYCLE'
    | 'ADMIN_LOGIN'
    | 'ADMIN_BOOTSTRAP';
  details: string;
  created_at: string;
}
