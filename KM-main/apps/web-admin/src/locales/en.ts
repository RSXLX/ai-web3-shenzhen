export default {
  layout: {
    title: 'KMarket Admin',
    home: 'Home',
    logout: 'Logout',
    back: 'Back'
  },
  login: {
    title: 'KMarket Admin',
    subtitle: 'Please login with admin account',
    email_placeholder: 'Enter email',
    password_placeholder: 'Enter password',
    submit: 'Login',
    submitting: 'Logging in...',
    rules: {
      email_required: 'Email is required',
      email_invalid: 'Invalid email address',
      password_required: 'Password is required',
      password_length: 'Password must be at least 6 characters'
    },
    messages: {
      success: 'Login successful',
      failed: 'Login failed',
      auto_redirect: 'Already logged in, redirecting...'
    }
  },
  dashboard: {
    title: 'Dashboard',
    stats: {
      total_users: 'Total Users',
      total_orders: 'Total Orders',
      active_markets: 'Active Markets',
      total_volume: 'Total Volume'
    },
    charts: {
      order_trend: 'Order Trend',
      market_dist: 'Market Distribution',
      days_7: 'Last 7 Days',
      days_30: 'Last 30 Days',
      orders: 'Orders'
    },
    pending: {
      orders_title: 'Pending Orders',
      markets_title: 'Pending Markets',
      no_orders: 'No pending orders',
      no_markets: 'No pending markets',
      user: 'User',
      amount: 'Amount',
      home_team: 'Home Team',
      away_team: 'Away Team'
    },
    errors: {
      load_stats: 'Failed to load statistics',
      load_orders: 'Failed to load pending orders',
      load_markets: 'Failed to load pending markets',
      load_trend: 'Failed to load order trend',
      load_dist: 'Failed to load market distribution'
    }
  },
  markets: {
    title: 'Market Management',
    create: 'Create Market',
    edit: 'Edit Market',
    detail: 'Market Details',
    form: {
      keyword: 'Keyword',
      keyword_placeholder: 'Team Name/ID',
      league: 'League',
      home_team: 'Home Team',
      away_team: 'Away Team',
      game_time: 'Game Time',
      odds_home: 'Home Odds',
      odds_away: 'Away Odds',
      odds_hint: '(e.g., 1.90)',
      save: 'Save',
      create: 'Create',
      select_league: 'Select League',
      input_home: 'Enter Home Team',
      input_away: 'Enter Away Team',
      select_time: 'Select Game Time'
    },
    status: {
      label: 'Status',
      all: 'All',
      pending: 'Pending',
      active: 'Active',
      settled: 'Settled',
      cancelled: 'Cancelled'
    },
    table: {
      market_id: 'Market ID',
      match: 'Match',
      start_time: 'Start Time',
      score: 'Score',
      odds: 'Odds',
      status: 'Status',
      onchain: 'Onchain',
      onchain_bound: 'Bound',
      onchain_unbound: 'Unbound',
      action: 'Action',
      detail: 'Detail',
      edit: 'Edit',
      settle: 'Settle',
      view_order: 'View Orders'
    },
    settle: {
      title: 'Settle Market',
      prompt: 'Enter Winner (0=Home, 1=Away)',
      success: 'Settled Successfully'
    },
    messages: {
      save_success: 'Saved Successfully',
      load_error: 'Failed to load market list',
      detail_error: 'Failed to load market details',
      confirm_deactivate: 'Are you sure you want to deactivate this market?',
      deactivate_success: 'Deactivated'
    },
    detail_labels: {
      sport: 'Sport Type',
      initial_odds: 'Initial Odds',
      onchain_id: 'Onchain Market ID',
      settle_tip: 'Please select the winner. This action will trigger on-chain and database settlement and cannot be undone.',
      confirm_settle: 'Settling as: ',
      win: 'Win',
      btn_confirm_settle: 'Confirm Settle',
      btn_deactivate: 'Deactivate Market',
      btn_bind: 'Bind Onchain'
    },
    bind: {
      title: 'Bind',
      prompt: 'Enter Onchain Market ID',
      success: 'Bind Success'
    }
  },
  orders: {
    title: 'Order Management',
    detail_title: 'Order Detail #{id}',
    detail_page_title: 'Order Detail',
    filter: {
      status: 'Status',
      market_id: 'Market ID',
      date_range: 'Date Range',
      start_date: 'Start Date',
      end_date: 'End Date',
      all_status: 'All Status'
    },
    status: {
      pending: 'Pending',
      matched: 'Matched',
      settled: 'Settled',
      cancelled: 'Cancelled',
      win: 'Win',
      lose: 'Lose'
    },
    table: {
      order_id: 'Order ID',
      user_id: 'User ID',
      side: 'Side',
      side_home: 'Home',
      side_away: 'Away',
      amount: 'Amount',
      odds: 'Odds',
      result: 'Result',
      payout: 'Payout',
      created_at: 'Created At',
      action: 'Action',
      detail: 'Detail',
      cancel: 'Cancel'
    },
    cancel: {
      title: 'Cancel Order',
      prompt: 'Enter Cancel Reason',
      error_empty: 'Please enter reason',
      success: 'Order Cancelled'
    },
    messages: {
      load_error: 'Failed to load order list',
      detail_error: 'Failed to load order details'
    }
  },
  users: {
    title: 'User Management',
    search: {
      label: 'Search',
      placeholder: 'User ID/Address (Enter to search)',
      status: 'Status',
      all_status: 'All Status',
      active: 'Active',
      disabled: 'Disabled',
      submit: 'Search',
      reset: 'Reset'
    },
    batch: {
      selected: '{count} users selected',
      disable: 'Batch Disable',
      enable: 'Batch Enable',
      cancel: 'Deselect',
      export_csv: 'Export CSV'
    },
    table: {
      address: 'Wallet Address',
      balance: 'Balance',
      status: 'Status',
      tags: 'Tags',
      blacklist: 'Blacklist',
      whitelist: 'Whitelist',
      created_at: 'Registered At',
      action: 'Action',
      detail: 'Details',
      enable: 'Enable',
      disable: 'Disable',
      status_active: 'Active',
      status_disabled: 'Disabled'
    },
    messages: {
      confirm_action: 'Are you sure you want to {action} this user?',
      confirm_batch_action: 'Are you sure you want to {action} the selected {count} users?',
      action_success: '{action} successful',
      batch_action_success: 'Successfully {action} {count} users',
      export_start: 'Export started, please check downloads',
      confirm_blacklist: 'Are you sure you want to {action} this user to/from blacklist?',
      confirm_whitelist: 'Are you sure you want to {action} this user to/from whitelist?'
    },
    detail: {
      title: 'User Details',
      basic_info: 'Basic Info',
      updated_at: 'Updated At',
      is_blacklisted: 'Blacklisted',
      is_whitelisted: 'Whitelisted',
      yes: 'Yes',
      no: 'No',
      stats: 'Statistics',
      total_orders: 'Total Orders',
      total_pnl: 'Total PnL',
      order_history: 'Order History',
      order_id: 'Order ID',
      market: 'Market',
      amount: 'Amount',
      option: 'Option',
      pnl: 'PnL',
      created_at: 'Created At',
      actions: {
        disable_account: 'Disable Account',
        enable_account: 'Enable Account',
        add_blacklist: 'Add to Blacklist',
        remove_blacklist: 'Remove from Blacklist',
        add_whitelist: 'Add to Whitelist',
        remove_whitelist: 'Remove from Whitelist',
        add: 'Add',
        remove: 'Remove'
      },
      orders: {
        placed: 'Placed',
        settled: 'Settled',
        cancelled: 'Cancelled',
        liquidated: 'Liquidated'
      }
    }
  },
  audit: {
    title: 'Audit Log',
    search: {
      actor: 'Actor ID',
      actor_placeholder: 'Numeric ID',
      resource: 'Resource Type',
      all: 'All',
      users: 'Users',
      orders: 'Orders',
      markets: 'Markets',
      admins: 'Admins'
    },
    table: {
      id: 'ID',
      actor: 'Actor',
      action: 'Action',
      resource: 'Resource',
      resource_id: 'Resource ID',
      detail: 'Detail',
      time: 'Time',
      view: 'View'
    },
    dialog: {
      title: 'Operation Detail'
    }
  },
  carousel: {
    title: 'Carousel Management',
    add: 'Add Item',
    table: {
      image: 'Image',
      title: 'Title',
      link: 'Link',
      sort: 'Sort',
      status: 'Status',
      active: 'Active',
      disabled: 'Disabled',
      action: 'Action',
      edit: 'Edit',
      delete: 'Delete'
    },
    dialog: {
      edit_title: 'Edit Item',
      add_title: 'Add Item',
      title: 'Title',
      image_url: 'Image URL',
      link_url: 'Link URL',
      sort: 'Order',
      enable: 'Enable',
      cancel: 'Cancel',
      confirm: 'Confirm'
    },
    messages: {
      save_success: 'Saved Successfully',
      confirm_delete: 'Are you sure you want to delete this item?',
      delete_success: 'Deleted Successfully'
    }
  },
  maintenance: {
    title: 'System Maintenance',
    dedupe: {
      title: 'Deduplicate Markets',
      market_id: 'Market ID',
      placeholder: 'Enter Market ID',
      btn: 'Deduplicate',
      kept: 'Kept ID',
      deleted: 'Deleted IDs',
      none: 'None',
      success: 'Deduplication Complete'
    },
    inspect: {
      title: 'Inspect Market',
      btn: 'Inspect'
    }
  },
  nba: {
    title: 'NBA Data Management',
    import: {
      teams: 'Import Teams',
      teams_btn: 'Import Team Data',
      players: 'Import Players',
      players_btn: 'Import Player Data',
      stats: 'Import Stats',
      stats_btn: 'Import Stats Data',
      success: 'Import Complete'
    },
    simulate: {
      title: 'Simulate Market Data',
      home: 'Home Team',
      away: 'Away Team',
      count: 'Count',
      btn: 'Generate',
      success: 'Simulation Complete'
    }
  },
  onchain: {
    title: 'Onchain Operations',
    create: {
      title: 'Create Onchain Market',
      market_id: 'Market ID',
      amount: 'Bet Amount',
      btn: 'Create',
      success: 'Created Successfully'
    },
    nba: {
      title: 'Create & Bind NBA Market',
      fixture_id: 'Fixture ID',
      home: 'Home Team',
      away: 'Away Team',
      time: 'Game Time',
      odds_home: 'Home Odds',
      odds_away: 'Away Odds',
      btn: 'Create & Bind',
      success: 'Created & Bound Successfully'
    },
    result: {
      title: 'Operation Result'
    }
  }
}
