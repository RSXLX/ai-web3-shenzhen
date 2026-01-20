"""
生产环境监控脚本

功能:
1. 监控 TheRundown API 调用状态
2. 数据质量检查
3. 性能指标记录
4. 异常告警
"""

import os
import time
import json
import logging
from datetime import datetime, timedelta
from typing import Dict, List, Any
from pathlib import Path

# 配置日志
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s [%(levelname)s] %(message)s',
    handlers=[
        logging.FileHandler('production_monitor.log'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

class ProductionMonitor:
    """生产环境监控"""
    
    def __init__(self):
        self.metrics_file = 'production_metrics.json'
        self.alert_threshold = {
            'api_failure_rate': 0.2,  # 20% 失败率告警
            'avg_response_time': 5000,  # 5秒响应时间告警
            'data_staleness': 600,  # 10分钟无数据告警
        }
        self.metrics = self._load_metrics()
    
    def _load_metrics(self) -> Dict:
        """加载历史指标"""
        if Path(self.metrics_file).exists():
            with open(self.metrics_file, 'r') as f:
                return json.load(f)
        return {
            'total_requests': 0,
            'successful_requests': 0,
            'failed_requests': 0,
            'total_events_fetched': 0,
            'last_successful_fetch': None,
            'response_times': [],
            'errors': []
        }
    
    def _save_metrics(self):
        """保存指标"""
        with open(self.metrics_file, 'w') as f:
            json.dump(self.metrics, f, indent=2)
    
    def record_api_call(self, success: bool, response_time_ms: float, 
                       events_count: int = 0, error: str = None):
        """记录API调用"""
        self.metrics['total_requests'] += 1
        
        if success:
            self.metrics['successful_requests'] += 1
            self.metrics['total_events_fetched'] += events_count
            self.metrics['last_successful_fetch'] = datetime.now().isoformat()
            self.metrics['response_times'].append(response_time_ms)
            
            # 只保留最近100次响应时间
            if len(self.metrics['response_times']) > 100:
                self.metrics['response_times'] = self.metrics['response_times'][-100:]
            
            logger.info(f"✅ API call successful: {events_count} events in {response_time_ms:.0f}ms")
        else:
            self.metrics['failed_requests'] += 1
            self.metrics['errors'].append({
                'timestamp': datetime.now().isoformat(),
                'error': error
            })
            
            # 只保留最近50个错误
            if len(self.metrics['errors']) > 50:
                self.metrics['errors'] = self.metrics['errors'][-50:]
            
            logger.error(f"❌ API call failed: {error}")
        
        self._save_metrics()
        self._check_alerts()
    
    def _check_alerts(self):
        """检查告警条件"""
        # 计算失败率
        if self.metrics['total_requests'] > 10:
            failure_rate = self.metrics['failed_requests'] / self.metrics['total_requests']
            if failure_rate > self.alert_threshold['api_failure_rate']:
                self._send_alert(f"⚠️  API failure rate too high: {failure_rate:.1%}")
        
        # 检查响应时间
        if self.metrics['response_times']:
            avg_time = sum(self.metrics['response_times']) / len(self.metrics['response_times'])
            if avg_time > self.alert_threshold['avg_response_time']:
                self._send_alert(f"⚠️  Average response time too high: {avg_time:.0f}ms")
        
        # 检查数据新鲜度
        if self.metrics['last_successful_fetch']:
            last_fetch = datetime.fromisoformat(self.metrics['last_successful_fetch'])
            staleness = (datetime.now() - last_fetch).total_seconds()
            if staleness > self.alert_threshold['data_staleness']:
                self._send_alert(f"⚠️  Data is stale: last fetch {staleness/60:.1f} minutes ago")
    
    def _send_alert(self, message: str):
        """发送告警"""
        logger.warning(f"🚨 ALERT: {message}")
        # TODO: 集成实际的告警系统 (邮件、Slack、钉钉等)
    
    def get_health_status(self) -> Dict:
        """获取健康状态"""
        total = self.metrics['total_requests']
        success = self.metrics['successful_requests']
        
        status = {
            'status': 'healthy',
            'total_requests': total,
            'success_rate': f"{(success/total*100):.1f}%" if total > 0 else 'N/A',
            'avg_response_time': f"{sum(self.metrics['response_times'])/len(self.metrics['response_times']):.0f}ms" if self.metrics['response_times'] else 'N/A',
            'total_events': self.metrics['total_events_fetched'],
            'last_fetch': self.metrics['last_successful_fetch'],
            'recent_errors': self.metrics['errors'][-5:] if self.metrics['errors'] else []
        }
        
        # 判断健康状态
        if total > 0:
            failure_rate = (total - success) / total
            if failure_rate > 0.5:
                status['status'] = 'critical'
            elif failure_rate > 0.2:
                status['status'] = 'warning'
        
        return status
    
    def print_dashboard(self):
        """打印监控面板"""
        health = self.get_health_status()
        
        print("\n" + "="*80)
        print("📊 生产环境监控面板")
        print("="*80)
        print(f"状态: {self._get_status_emoji(health['status'])} {health['status'].upper()}")
        print(f"总请求数: {health['total_requests']}")
        print(f"成功率: {health['success_rate']}")
        print(f"平均响应: {health['avg_response_time']}")
        print(f"总事件数: {health['total_events']}")
        print(f"最后获取: {health['last_fetch'] or 'Never'}")
        
        if health['recent_errors']:
            print(f"\n最近错误 ({len(health['recent_errors'])}):")
            for err in health['recent_errors']:
                print(f"  - {err['timestamp'][:19]}: {err['error'][:60]}")
        
        print("="*80 + "\n")
    
    def _get_status_emoji(self, status: str) -> str:
        return {'healthy': '✅', 'warning': '⚠️', 'critical': '❌'}.get(status, '❓')


class DataQualityChecker:
    """数据质量检查"""
    
    def __init__(self):
        self.issues = []
    
    def check_event_data(self, event: Dict) -> bool:
        """检查单个事件数据质量"""
        issues = []
        
        # 必需字段检查
        required_fields = ['event_id', 'event_date', 'teams']
        for field in required_fields:
            if not event.get(field):
                issues.append(f"Missing required field: {field}")
        
        # 球队数据检查
        teams = event.get('teams', [])
        if len(teams) < 2:
            issues.append(f"Insufficient teams: {len(teams)}")
        else:
            has_home = any(t.get('is_home') for t in teams)
            has_away = any(t.get('is_away') for t in teams)
            if not (has_home and has_away):
                issues.append("Missing home/away team designation")
        
        # 赔率数据检查
        lines = event.get('lines', {})
        if not lines:
            issues.append("No odds data available")
        else:
            # 检查是否有有效赔率(非0.0001)
            valid_odds = False
            for line_data in lines.values():
                ml = line_data.get('moneyline', {})
                if ml.get('moneyline_home', 0) not in [0, 0.0001] and \
                   ml.get('moneyline_away', 0) not in [0, 0.0001]:
                    valid_odds = True
                    break
            
            if not valid_odds:
                issues.append("All odds lines are off/closed")
        
        if issues:
            self.issues.extend([{
                'event_id': event.get('event_id'),
                'issues': issues
            }])
            return False
        
        return True
    
    def check_all_events(self, events: List[Dict]) -> Dict:
        """检查所有事件"""
        self.issues = []
        total = len(events)
        valid = sum(1 for e in events if self.check_event_data(e))
        
        result = {
            'total_events': total,
            'valid_events': valid,
            'invalid_events': total - valid,
            'quality_score': f"{(valid/total*100):.1f}%" if total > 0 else 'N/A',
            'issues': self.issues
        }
        
        logger.info(f"Data Quality: {result['quality_score']} ({valid}/{total} valid)")
        
        return result


# 测试运行
if __name__ == '__main__':
    print("🚀 启动生产环境监控...\n")
    
    monitor = ProductionMonitor()
    quality = DataQualityChecker()
    
    # 模拟测试
    from therundown_client import TheRundownClient
    
    client = TheRundownClient()
    
    # 执行测试调用
    start_time = time.time()
    events = client.get_events()
    response_time = (time.time() - start_time) * 1000
    
    if events:
        monitor.record_api_call(
            success=True,
            response_time_ms=response_time,
            events_count=len(events)
        )
        
        # 数据质量检查
        quality_result = quality.check_all_events(events)
        print(f"\n📊 数据质量报告:")
        print(f"  总事件: {quality_result['total_events']}")
        print(f"  有效事件: {quality_result['valid_events']}")
        print(f"  质量分数: {quality_result['quality_score']}")
    else:
        monitor.record_api_call(
            success=False,
            response_time_ms=response_time,
            error="No events returned"
        )
    
    # 显示监控面板
    monitor.print_dashboard()
