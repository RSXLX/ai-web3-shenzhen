export default {
  layout: {
    title: 'KMarket Admin',
    home: '首页',
    logout: '退出登录',
    back: '返回'
  },
  login: {
    title: 'KMarket 管理后台',
    subtitle: '请使用管理员账号登录',
    email_placeholder: '请输入邮箱',
    password_placeholder: '请输入密码',
    submit: '登录',
    submitting: '登录中...',
    rules: {
      email_required: '请输入邮箱',
      email_invalid: '请输入有效的邮箱地址',
      password_required: '请输入密码',
      password_length: '密码至少6个字符'
    },
    messages: {
      success: '登录成功',
      failed: '登录失败',
      auto_redirect: '检测到已登录，自动跳转'
    }
  },
  dashboard: {
    title: '仪表盘',
    stats: {
      total_users: '总用户数',
      total_orders: '总订单数',
      active_markets: '活跃市场',
      total_volume: '总交易量'
    },
    charts: {
      order_trend: '订单趋势',
      market_dist: '市场分布',
      days_7: '近7天',
      days_30: '近30天',
      orders: '订单数'
    },
    pending: {
      orders_title: '待处理订单',
      markets_title: '待结算市场',
      no_orders: '暂无待处理订单',
      no_markets: '暂无待结算市场',
      user: '用户',
      amount: '金额',
      home_team: '主队',
      away_team: '客队'
    },
    errors: {
      load_stats: '加载统计数据失败',
      load_orders: '加载待处理订单失败',
      load_markets: '加载待结算市场失败',
      load_trend: '加载订单趋势失败',
      load_dist: '加载市场分布失败'
    }
  },
  markets: {
    title: '市场管理',
    create: '创建市场',
    edit: '编辑市场',
    detail: '市场详情',
    form: {
      keyword: '关键字',
      keyword_placeholder: '球队名称/ID',
      league: '联赛',
      home_team: '主队',
      away_team: '客队',
      game_time: '比赛时间',
      odds_home: '主队赔率',
      odds_away: '客队赔率',
      odds_hint: '（例如：1.90）',
      save: '保存',
      create: '创建',
      select_league: '请选择联赛',
      input_home: '请输入主队名称',
      input_away: '请输入客队名称',
      select_time: '请选择比赛时间'
    },
    status: {
      label: '状态',
      all: '全部',
      pending: '待开始',
      active: '进行中',
      settled: '已结算',
      cancelled: '已取消'
    },
    table: {
      market_id: '市场ID',
      match: '对阵',
      start_time: '比赛时间',
      score: '比分',
      odds: '赔率',
      status: '状态',
      onchain: '链上',
      onchain_bound: '已绑定',
      onchain_unbound: '未绑定',
      action: '操作',
      detail: '详情',
      edit: '编辑',
      settle: '结算',
      view_order: '查看订单'
    },
    settle: {
      title: '结算市场',
      prompt: '请输入获胜方（0=主队, 1=客队）',
      success: '结算成功'
    },
    messages: {
      save_success: '保存成功',
      load_error: '加载市场列表失败',
      detail_error: '加载市场详情失败',
      confirm_deactivate: '确定停用该市场吗？',
      deactivate_success: '已停用'
    },
    detail_labels: {
      sport: '运动类型',
      initial_odds: '初始赔率',
      onchain_id: '链上市场ID',
      settle_tip: '请选择获胜方，此操作将触发链上和数据库的结算流程，不可撤销。',
      confirm_settle: '即将结算为：',
      win: '胜',
      btn_confirm_settle: '确认结算',
      btn_deactivate: '停用市场',
      btn_bind: '绑定链上'
    },
    bind: {
      title: '绑定',
      prompt: '请输入链上市场ID',
      success: '绑定成功'
    }
  },
  orders: {
    title: '订单管理',
    detail_title: '订单详情 #{id}',
    detail_page_title: '订单详情',
    filter: {
      status: '状态',
      market_id: '市场ID',
      date_range: '日期范围',
      start_date: '开始日期',
      end_date: '结束日期',
      all_status: '全部状态'
    },
    status: {
      pending: '待处理',
      matched: '已匹配',
      settled: '已结算',
      cancelled: '已取消',
      win: '赢',
      lose: '输'
    },
    table: {
      order_id: '订单ID',
      user_id: '用户ID',
      side: '方向',
      side_home: '主队',
      side_away: '客队',
      amount: '金额',
      odds: '赔率',
      result: '结果',
      payout: '派彩金额',
      created_at: '创建时间',
      action: '操作',
      detail: '详情',
      cancel: '取消'
    },
    cancel: {
      title: '取消订单',
      prompt: '请输入取消原因',
      error_empty: '请输入原因',
      success: '订单已取消'
    },
    messages: {
      load_error: '加载订单列表失败',
      detail_error: '加载订单详情失败'
    }
  },
  users: {
    title: '用户管理',
    search: {
      label: '搜索',
      placeholder: '用户ID/地址 (回车搜索)',
      status: '状态',
      all_status: '全部状态',
      active: '正常',
      disabled: '禁用',
      submit: '搜索',
      reset: '重置'
    },
    batch: {
      selected: '已选择 {count} 个用户',
      disable: '批量禁用',
      enable: '批量启用',
      cancel: '取消选择',
      export_csv: '导出 CSV'
    },
    table: {
      address: '钱包地址',
      balance: '余额',
      status: '状态',
      tags: '标记',
      blacklist: '黑名单',
      whitelist: '白名单',
      created_at: '注册时间',
      action: '操作',
      detail: '详情',
      enable: '启用',
      disable: '禁用',
      status_active: '正常',
      status_disabled: '禁用'
    },
    messages: {
      confirm_action: '确定要{action}该用户吗？',
      confirm_batch_action: '确定要{action}选中的 {count} 个用户吗？',
      action_success: '{action}成功',
      batch_action_success: '成功{action} {count} 个用户',
      export_start: '导出已开始，请检查下载',
      confirm_blacklist: '确定要将该用户{action}黑名单吗？',
      confirm_whitelist: '确定要将该用户{action}白名单吗？'
    },
    detail: {
      title: '用户详情',
      basic_info: '基本信息',
      updated_at: '更新时间',
      is_blacklisted: '黑名单',
      is_whitelisted: '白名单',
      yes: '是',
      no: '否',
      stats: '统计数据',
      total_orders: '总订单数',
      total_pnl: '总盈亏',
      order_history: '订单历史',
      order_id: '订单ID',
      market: '市场',
      amount: '金额',
      option: '方向',
      pnl: '盈亏',
      created_at: '创建时间',
      actions: {
        disable_account: '禁用账户',
        enable_account: '启用账户',
        add_blacklist: '加入黑名单',
        remove_blacklist: '移除黑名单',
        add_whitelist: '加入白名单',
        remove_whitelist: '移除白名单',
        add: '加入',
        remove: '移除'
      },
      orders: {
        placed: '已下单',
        settled: '已结算',
        cancelled: '已取消',
        liquidated: '已强平'
      }
    }
  },
  audit: {
    title: '审计日志',
    search: {
      actor: '操作者ID',
      actor_placeholder: '数字ID',
      resource: '资源类型',
      all: '全部',
      users: '用户',
      orders: '订单',
      markets: '市场',
      admins: '管理员'
    },
    table: {
      id: 'ID',
      actor: '操作者',
      action: '操作',
      resource: '资源',
      resource_id: '资源ID',
      detail: '详情',
      time: '时间',
      view: '查看'
    },
    dialog: {
      title: '操作详情'
    }
  },
  carousel: {
    title: '轮播图管理',
    add: '添加轮播图',
    table: {
      image: '图片',
      title: '标题',
      link: '链接',
      sort: '排序',
      status: '状态',
      active: '启用',
      disabled: '禁用',
      action: '操作',
      edit: '编辑',
      delete: '删除'
    },
    dialog: {
      edit_title: '编辑轮播图',
      add_title: '添加轮播图',
      title: '标题',
      image_url: '图片URL',
      link_url: '链接URL',
      sort: '排序',
      enable: '启用',
      cancel: '取消',
      confirm: '确定'
    },
    messages: {
      save_success: '保存成功',
      confirm_delete: '确定删除该轮播图吗？',
      delete_success: '删除成功'
    }
  },
  maintenance: {
    title: '系统维护',
    dedupe: {
      title: '市场去重',
      market_id: '市场ID',
      placeholder: '输入市场ID',
      btn: '执行去重',
      kept: '保留ID',
      deleted: '删除ID',
      none: '无',
      success: '去重完成'
    },
    inspect: {
      title: '市场检查',
      btn: '检查'
    }
  },
  nba: {
    title: 'NBA 数据管理',
    import: {
      teams: '导入球队',
      teams_btn: '导入球队数据',
      players: '导入球员',
      players_btn: '导入球员数据',
      stats: '导入统计',
      stats_btn: '导入统计数据',
      success: '导入完成'
    },
    simulate: {
      title: '模拟市场数据',
      home: '主队',
      away: '客队',
      count: '数量',
      btn: '生成',
      success: '模拟完成'
    }
  },
  onchain: {
    title: '链上操作',
    create: {
      title: '创建链上市场',
      market_id: '市场ID',
      amount: '下注金额',
      btn: '创建',
      success: '创建成功'
    },
    nba: {
      title: 'NBA 市场一键创建',
      fixture_id: 'Fixture ID',
      home: '主队',
      away: '客队',
      time: '比赛时间',
      odds_home: '主队赔率',
      odds_away: '客队赔率',
      btn: '创建并绑定',
      success: '创建并绑定成功'
    },
    result: {
      title: '操作结果'
    }
  }
}
