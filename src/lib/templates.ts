import { Template } from '@/types';

export const SCREEN_TEMPLATES: Template[] = [
  {
    id: 'saas-dashboard',
    name: 'SaaS Dashboard',
    description: 'Complete SaaS app with auth, dashboard, analytics, settings',
    category: 'Business',
    icon: '📊',
    tags: ['saas', 'dashboard', 'analytics', 'auth'],
    techStack: 'Next.js',
    connections: [
      { id: 'c1', source: 's1', target: 's2' },
      { id: 'c2', source: 's2', target: 's3' },
      { id: 'c3', source: 's2', target: 's4' },
      { id: 'c4', source: 's2', target: 's5' },
    ],
    screens: [
      {
        id: 's1', name: 'Login', tech: 'Next.js', description: 'Authentication screen',
        x: 60, y: 200, connectsTo: ['s2'],
        html: `<div style="width:100%;height:100%;background:#0f0f0f;display:flex;align-items:center;justify-content:center;font-family:system-ui">
          <div style="width:240px;padding:24px;background:#1a1a1a;border-radius:12px;border:1px solid #222">
            <div style="width:32px;height:32px;background:#3b82f6;border-radius:8px;margin-bottom:16px"></div>
            <div style="font-size:13px;font-weight:600;color:#fff;margin-bottom:4px">Welcome back</div>
            <div style="font-size:9px;color:#666;margin-bottom:16px">Sign in to your account</div>
            <div style="margin-bottom:8px"><div style="font-size:8px;color:#888;margin-bottom:3px">Email</div><div style="height:24px;background:#111;border:1px solid #333;border-radius:6px"></div></div>
            <div style="margin-bottom:12px"><div style="font-size:8px;color:#888;margin-bottom:3px">Password</div><div style="height:24px;background:#111;border:1px solid #333;border-radius:6px"></div></div>
            <div style="height:28px;background:#3b82f6;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:9px;font-weight:500;color:#fff">Sign In</div>
          </div></div>`,
      },
      {
        id: 's2', name: 'Dashboard', tech: 'Next.js', description: 'Main dashboard overview',
        x: 340, y: 80, connectsTo: ['s3', 's4', 's5'],
        html: `<div style="width:100%;height:100%;background:#0f0f0f;font-family:system-ui;display:flex">
          <div style="width:44px;background:#111;border-right:1px solid #1a1a1a;padding:8px 0;display:flex;flex-direction:column;align-items:center;gap:8px">
            <div style="width:24px;height:24px;background:#3b82f6;border-radius:6px"></div>
            ${['◈','⊞','◎','⚙'].map(i=>`<div style="width:28px;height:28px;border-radius:6px;background:#1a1a1a;display:flex;align-items:center;justify-content:center;color:#555;font-size:10px">${i}</div>`).join('')}
          </div>
          <div style="flex:1;padding:10px">
            <div style="font-size:11px;font-weight:600;color:#fff;margin-bottom:8px">Dashboard</div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-bottom:8px">
              ${[['$24.5k','Revenue','↑12%'],['1,234','Users','↑8%'],['98.2%','Uptime','→0%']].map(([v,l,c])=>`<div style="background:#1a1a1a;border:1px solid #222;border-radius:6px;padding:6px"><div style="font-size:10px;font-weight:600;color:#fff">${v}</div><div style="font-size:7px;color:#666">${l}</div><div style="font-size:7px;color:#22c55e">${c}</div></div>`).join('')}
            </div>
            <div style="background:#1a1a1a;border:1px solid #222;border-radius:6px;padding:8px;height:60px">
              <div style="font-size:8px;color:#888;margin-bottom:4px">Revenue Chart</div>
              <svg viewBox="0 0 200 40" style="width:100%"><polyline points="0,35 30,28 60,20 90,25 120,15 150,10 200,8" fill="none" stroke="#3b82f6" stroke-width="1.5"/><polyline points="0,35 30,28 60,20 90,25 120,15 150,10 200,8 200,40 0,40" fill="rgba(59,130,246,0.1)" stroke="none"/></svg>
            </div>
          </div></div>`,
      },
      {
        id: 's3', name: 'Analytics', tech: 'Next.js', description: 'Detailed analytics and metrics',
        x: 620, y: 60, connectsTo: [],
        html: `<div style="width:100%;height:100%;background:#0f0f0f;padding:12px;font-family:system-ui">
          <div style="font-size:11px;font-weight:600;color:#fff;margin-bottom:10px">Analytics</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px">
            ${[['Sessions','4,521','↑23%','#3b82f6'],['Bounce Rate','32%','↓5%','#f97316'],['Conv Rate','3.2%','↑1%','#22c55e'],['Avg Session','2m 34s','↑18s','#a855f7']].map(([l,v,c,col])=>`<div style="background:#1a1a1a;border:1px solid #222;border-radius:6px;padding:6px"><div style="font-size:7px;color:#666;margin-bottom:2px">${l}</div><div style="font-size:11px;font-weight:600;color:#fff">${v}</div><div style="font-size:7px;color:${col}">${c}</div></div>`).join('')}
          </div>
          <div style="background:#1a1a1a;border:1px solid #222;border-radius:6px;padding:8px">
            <div style="font-size:8px;color:#888;margin-bottom:6px">Traffic Sources</div>
            ${[['Organic','45%','#3b82f6'],['Paid','28%','#a855f7'],['Direct','17%','#f97316'],['Social','10%','#22c55e']].map(([l,p,c])=>`<div style="display:flex;align-items:center;gap:6px;margin-bottom:4px"><div style="width:6px;height:6px;border-radius:50%;background:${c}"></div><div style="font-size:7px;color:#888;flex:1">${l}</div><div style="flex:1;height:4px;background:#222;border-radius:2px"><div style="width:${p};height:4px;background:${c};border-radius:2px"></div></div><div style="font-size:7px;color:#666">${p}</div></div>`).join('')}
          </div></div>`,
      },
      {
        id: 's4', name: 'Users', tech: 'Next.js', description: 'User management table',
        x: 620, y: 240, connectsTo: [],
        html: `<div style="width:100%;height:100%;background:#0f0f0f;padding:12px;font-family:system-ui">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
            <div style="font-size:11px;font-weight:600;color:#fff">Users</div>
            <div style="background:#3b82f6;border-radius:4px;padding:3px 8px;font-size:7px;color:#fff">+ Invite</div>
          </div>
          <div style="background:#1a1a1a;border:1px solid #222;border-radius:6px;overflow:hidden">
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;padding:6px 8px;border-bottom:1px solid #222">
              ${['Name','Role','Status'].map(h=>`<div style="font-size:7px;color:#555;font-weight:600">${h}</div>`).join('')}
            </div>
            ${[['Alex Johnson','Admin','Active'],['Maria Garcia','Editor','Active'],['Sam Chen','Viewer','Inactive'],['Emma Davis','Admin','Active']].map(([n,r,s])=>`
              <div style="display:grid;grid-template-columns:1fr 1fr 1fr;padding:5px 8px;border-bottom:1px solid #1a1a1a;align-items:center">
                <div style="font-size:8px;color:#ccc">${n}</div>
                <div style="font-size:7px;color:#888">${r}</div>
                <div style="font-size:7px;color:${s==='Active'?'#22c55e':'#666'};background:${s==='Active'?'rgba(34,197,94,0.1)':'#1a1a1a'};border-radius:3px;padding:1px 5px;display:inline-block">${s}</div>
              </div>`).join('')}
          </div></div>`,
      },
      {
        id: 's5', name: 'Settings', tech: 'Next.js', description: 'Account and app settings',
        x: 620, y: 400, connectsTo: [],
        html: `<div style="width:100%;height:100%;background:#0f0f0f;padding:12px;font-family:system-ui">
          <div style="font-size:11px;font-weight:600;color:#fff;margin-bottom:10px">Settings</div>
          <div style="display:flex;gap:8px">
            <div style="width:80px;flex-shrink:0">
              ${['Profile','Security','Billing','Notifications','API Keys'].map((s,i)=>`<div style="padding:5px 8px;border-radius:5px;font-size:8px;color:${i===0?'#fff':'#666'};background:${i===0?'#1e3a5f':'transparent'};margin-bottom:2px">${s}</div>`).join('')}
            </div>
            <div style="flex:1;background:#1a1a1a;border:1px solid #222;border-radius:6px;padding:10px">
              <div style="font-size:9px;font-weight:600;color:#fff;margin-bottom:8px">Profile Settings</div>
              ${['Display Name','Email','Bio'].map(l=>`<div style="margin-bottom:6px"><div style="font-size:7px;color:#666;margin-bottom:2px">${l}</div><div style="height:20px;background:#111;border:1px solid #333;border-radius:4px"></div></div>`).join('')}
              <div style="height:22px;background:#3b82f6;border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:8px;color:#fff;margin-top:6px">Save Changes</div>
            </div>
          </div></div>`,
      },
    ],
  },
  {
    id: 'ecommerce',
    name: 'E-Commerce Store',
    description: 'Product catalog, cart, checkout, orders',
    category: 'Commerce',
    icon: '🛍️',
    tags: ['ecommerce', 'shop', 'cart', 'checkout'],
    techStack: 'Next.js',
    connections: [
      { id: 'c1', source: 's1', target: 's2' },
      { id: 'c2', source: 's2', target: 's3' },
      { id: 'c3', source: 's3', target: 's4' },
      { id: 'c4', source: 's4', target: 's5' },
    ],
    screens: [
      {
        id: 's1', name: 'Home', tech: 'Next.js', description: 'Landing page',
        x: 60, y: 200, connectsTo: ['s2'],
        html: `<div style="width:100%;height:100%;background:#0a0a0a;font-family:system-ui">
          <div style="background:#111;padding:8px 12px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #222">
            <div style="font-size:11px;font-weight:700;color:#fff">SHOP<span style="color:#f97316">CO</span></div>
            <div style="display:flex;gap:8px">${['Home','Products','About'].map(i=>`<span style="font-size:8px;color:#888">${i}</span>`).join('')}</div>
            <div style="background:#f97316;border-radius:4px;padding:3px 8px;font-size:7px;color:#fff">Cart (3)</div>
          </div>
          <div style="padding:12px;text-align:center">
            <div style="font-size:14px;font-weight:700;color:#fff;margin-bottom:4px">Summer Sale</div>
            <div style="font-size:8px;color:#888;margin-bottom:10px">Up to 50% off on selected items</div>
            <div style="background:#f97316;border-radius:6px;padding:5px 16px;font-size:8px;color:#fff;display:inline-block">Shop Now</div>
          </div>
          <div style="padding:0 12px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px">
            ${['👟 Shoes $89','👕 Tees $29','🎒 Bags $120'].map(p=>`<div style="background:#1a1a1a;border:1px solid #222;border-radius:6px;padding:6px;text-align:center"><div style="height:30px;background:#222;border-radius:4px;margin-bottom:4px;display:flex;align-items:center;justify-content:center;font-size:14px">${p.split(' ')[0]}</div><div style="font-size:7px;color:#ccc">${p.split(' ').slice(1).join(' ')}</div></div>`).join('')}
          </div></div>`,
      },
      {
        id: 's2', name: 'Products', tech: 'Next.js', description: 'Product listing with filters',
        x: 340, y: 80, connectsTo: ['s3'],
        html: `<div style="width:100%;height:100%;background:#0a0a0a;font-family:system-ui;display:flex">
          <div style="width:70px;background:#111;padding:8px;border-right:1px solid #1a1a1a">
            <div style="font-size:8px;font-weight:600;color:#fff;margin-bottom:8px">Filters</div>
            ${['Category','Price','Brand','Rating'].map(f=>`<div style="margin-bottom:8px"><div style="font-size:7px;color:#666;margin-bottom:3px">${f}</div>${['A','B','C'].map(()=>`<div style="display:flex;align-items:center;gap:3px;margin-bottom:2px"><div style="width:8px;height:8px;border:1px solid #444;border-radius:2px"></div><div style="height:6px;background:#222;border-radius:2px;flex:1"></div></div>`).join('')}</div>`).join('')}
          </div>
          <div style="flex:1;padding:8px">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
              ${[['👟','Sneakers','$89','⭐4.5'],['👕','Cotton Tee','$29','⭐4.2'],['🎒','Backpack','$120','⭐4.8'],['🧢','Cap','$35','⭐4.1']].map(([e,n,p,r])=>`<div style="background:#1a1a1a;border:1px solid #222;border-radius:6px;overflow:hidden"><div style="height:40px;background:#222;display:flex;align-items:center;justify-content:center;font-size:18px">${e}</div><div style="padding:5px"><div style="font-size:8px;color:#ccc">${n}</div><div style="display:flex;justify-content:space-between;align-items:center;margin-top:2px"><span style="font-size:8px;font-weight:600;color:#f97316">${p}</span><span style="font-size:7px;color:#888">${r}</span></div></div></div>`).join('')}
            </div>
          </div></div>`,
      },
      {
        id: 's3', name: 'Product Detail', tech: 'Next.js', description: 'Single product page',
        x: 620, y: 80, connectsTo: ['s4'],
        html: `<div style="width:100%;height:100%;background:#0a0a0a;padding:10px;font-family:system-ui">
          <div style="display:flex;gap:10px">
            <div style="width:100px;height:80px;background:#1a1a1a;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:28px;flex-shrink:0">👟</div>
            <div style="flex:1">
              <div style="font-size:10px;font-weight:600;color:#fff">Premium Sneakers</div>
              <div style="font-size:8px;color:#888;margin-bottom:4px">Nike · Running</div>
              <div style="font-size:13px;font-weight:700;color:#f97316">$89.99</div>
              <div style="display:flex;gap:4px;margin-top:4px">
                ${['40','41','42','43','44'].map(s=>`<div style="width:18px;height:18px;border:1px solid #333;border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:6px;color:#888">${s}</div>`).join('')}
              </div>
            </div>
          </div>
          <div style="font-size:7px;color:#666;margin:8px 0;line-height:1.5">Premium running shoes with advanced cushioning technology. Perfect for everyday training and casual wear.</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
            <div style="height:26px;background:#f97316;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:8px;color:#fff">Add to Cart</div>
            <div style="height:26px;background:#1a1a1a;border:1px solid #333;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:8px;color:#aaa">♡ Wishlist</div>
          </div></div>`,
      },
      {
        id: 's4', name: 'Cart', tech: 'Next.js', description: 'Shopping cart',
        x: 620, y: 260, connectsTo: ['s5'],
        html: `<div style="width:100%;height:100%;background:#0a0a0a;padding:10px;font-family:system-ui">
          <div style="font-size:10px;font-weight:600;color:#fff;margin-bottom:8px">Your Cart (3)</div>
          ${[['👟','Sneakers','$89.99','1'],['👕','Cotton Tee','$29.99','2'],['🎒','Backpack','$119.99','1']].map(([e,n,p,q])=>`<div style="display:flex;align-items:center;gap:6px;padding:5px 0;border-bottom:1px solid #1a1a1a"><div style="width:28px;height:28px;background:#1a1a1a;border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:14px">${e}</div><div style="flex:1"><div style="font-size:8px;color:#ccc">${n}</div><div style="font-size:7px;color:#888">Qty: ${q}</div></div><div style="font-size:9px;font-weight:600;color:#f97316">${p}</div></div>`).join('')}
          <div style="margin-top:8px;padding-top:6px;border-top:1px solid #222">
            <div style="display:flex;justify-content:space-between;font-size:9px;color:#fff;margin-bottom:8px"><span>Total</span><span style="color:#f97316;font-weight:700">$269.97</span></div>
            <div style="height:26px;background:#f97316;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:8px;color:#fff">Proceed to Checkout →</div>
          </div></div>`,
      },
      {
        id: 's5', name: 'Checkout', tech: 'Next.js', description: 'Payment checkout',
        x: 900, y: 200, connectsTo: [],
        html: `<div style="width:100%;height:100%;background:#0a0a0a;padding:10px;font-family:system-ui">
          <div style="font-size:10px;font-weight:600;color:#fff;margin-bottom:8px">Checkout</div>
          <div style="margin-bottom:8px"><div style="font-size:8px;color:#888;margin-bottom:4px">Shipping Address</div>
            ${['Full Name','Address','City, ZIP'].map(p=>`<div style="height:20px;background:#1a1a1a;border:1px solid #222;border-radius:4px;margin-bottom:4px;padding:0 6px;display:flex;align-items:center;font-size:7px;color:#444">${p}</div>`).join('')}
          </div>
          <div style="margin-bottom:8px"><div style="font-size:8px;color:#888;margin-bottom:4px">Payment</div>
            <div style="height:20px;background:#1a1a1a;border:1px solid #222;border-radius:4px;margin-bottom:4px;padding:0 6px;display:flex;align-items:center;gap:6px"><span style="font-size:10px">💳</span><span style="font-size:7px;color:#444">Card Number</span></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px">
              ${['MM/YY','CVV'].map(p=>`<div style="height:20px;background:#1a1a1a;border:1px solid #222;border-radius:4px;padding:0 6px;display:flex;align-items:center;font-size:7px;color:#444">${p}</div>`).join('')}
            </div>
          </div>
          <div style="height:26px;background:#22c55e;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:8px;color:#fff">Place Order · $269.97</div>
        </div>`,
      },
    ],
  },
  {
    id: 'ai-platform',
    name: 'AI ML Platform',
    description: 'ML model training platform like the reference UI',
    category: 'AI/ML',
    icon: '🤖',
    tags: ['ai', 'ml', 'training', 'models'],
    techStack: 'Next.js',
    connections: [
      { id: 'c1', source: 's1', target: 's2' },
      { id: 'c2', source: 's2', target: 's3' },
      { id: 'c3', source: 's2', target: 's4' },
      { id: 'c4', source: 's2', target: 's5' },
    ],
    screens: [
      {
        id: 's1', name: 'Login', tech: 'Next.js', description: 'Auth screen',
        x: 60, y: 200, connectsTo: ['s2'],
        html: `<div style="width:100%;height:100%;background:#070711;display:flex;align-items:center;justify-content:center;font-family:system-ui">
          <div style="text-align:center">
            <div style="font-size:16px;font-weight:800;background:linear-gradient(135deg,#6366f1,#a855f7);-webkit-background-clip:text;-webkit-text-fill-color:transparent;margin-bottom:4px">DataNova</div>
            <div style="font-size:8px;color:#666;margin-bottom:16px">AI for Life</div>
            <div style="width:200px;background:#111;border:1px solid #1e1e2e;border-radius:10px;padding:16px">
              ${['Email','Password'].map(p=>`<div style="margin-bottom:8px"><div style="font-size:7px;color:#888;margin-bottom:3px">${p}</div><div style="height:22px;background:#0a0a14;border:1px solid #2a2a3e;border-radius:5px"></div></div>`).join('')}
              <div style="height:26px;background:linear-gradient(135deg,#6366f1,#a855f7);border-radius:5px;display:flex;align-items:center;justify-content:center;font-size:8px;color:#fff">Sign In</div>
            </div>
          </div></div>`,
      },
      {
        id: 's2', name: 'Dashboard', tech: 'Next.js', description: 'ML platform dashboard',
        x: 340, y: 80, connectsTo: ['s3', 's4', 's5'],
        html: `<div style="width:100%;height:100%;background:#070711;font-family:system-ui;display:flex">
          <div style="width:44px;background:#0d0d1a;border-right:1px solid #1e1e2e;padding:8px 0;display:flex;flex-direction:column;align-items:center;gap:6px">
            <div style="width:24px;height:24px;background:linear-gradient(135deg,#6366f1,#a855f7);border-radius:5px;margin-bottom:4px"></div>
            ${['⊞','◎','⟳','⚡','⚙'].map(i=>`<div style="width:28px;height:28px;border-radius:5px;background:#111;display:flex;align-items:center;justify-content:center;color:#555;font-size:10px">${i}</div>`).join('')}
          </div>
          <div style="flex:1;padding:8px">
            <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-bottom:6px">
              ${[['12','Models','#6366f1'],['3.2B','Parameters','#a855f7'],['94.2%','Accuracy','#22c55e'],['8','Running','#f97316']].map(([v,l,c])=>`<div style="background:#0d0d1a;border:1px solid #1e1e2e;border-radius:5px;padding:5px;text-align:center"><div style="font-size:11px;font-weight:700;color:${c}">${v}</div><div style="font-size:7px;color:#555">${l}</div></div>`).join('')}
            </div>
            <div style="background:#0d0d1a;border:1px solid #1e1e2e;border-radius:6px;padding:6px;margin-bottom:5px">
              <div style="font-size:8px;color:#888;margin-bottom:4px">Training Progress</div>
              <svg viewBox="0 0 240 40" style="width:100%"><polyline points="0,38 30,32 60,26 90,22 120,18 150,14 180,10 210,7 240,5" fill="none" stroke="#6366f1" stroke-width="1.5"/><polyline points="0,38 30,32 60,26 90,22 120,18 150,14 180,10 210,7 240,5 240,40 0,40" fill="rgba(99,102,241,0.1)" stroke="none"/></svg>
            </div>
            <div style="font-size:8px;color:#888;margin-bottom:4px">Recent Models</div>
            ${[['GPT-Mini','Training','72%'],['BERT-Base','Complete','100%'],['ViT-S','Queued','0%']].map(([n,s,p])=>`<div style="display:flex;align-items:center;gap:6px;padding:3px 0;border-bottom:1px solid #1a1a2a"><div style="font-size:7px;color:#ccc;flex:1">${n}</div><div style="font-size:7px;color:#6366f1">${s}</div><div style="flex:1;height:3px;background:#1e1e2e;border-radius:2px"><div style="width:${p};height:3px;background:#6366f1;border-radius:2px"></div></div></div>`).join('')}
          </div></div>`,
      },
      {
        id: 's3', name: 'Fine-Tuning Studio', tech: 'Next.js', description: 'Model fine-tuning interface',
        x: 620, y: 60, connectsTo: [],
        html: `<div style="width:100%;height:100%;background:#070711;padding:10px;font-family:system-ui">
          <div style="font-size:10px;font-weight:600;color:#fff;margin-bottom:8px">Fine-Tuning Studio</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px">
            <div style="background:#0d0d1a;border:1px solid #1e1e2e;border-radius:6px;padding:6px">
              <div style="font-size:8px;color:#888;margin-bottom:4px">Base Model</div>
              <div style="height:18px;background:#111;border:1px solid #2a2a3e;border-radius:4px;margin-bottom:4px;font-size:7px;color:#6366f1;padding:0 6px;display:flex;align-items:center">GPT-3.5-Turbo</div>
              <div style="font-size:7px;color:#555">Dataset: 50K examples</div>
            </div>
            <div style="background:#0d0d1a;border:1px solid #1e1e2e;border-radius:6px;padding:6px">
              <div style="font-size:8px;color:#888;margin-bottom:4px">Hyperparameters</div>
              ${[['LR','2e-5'],['Epochs','3'],['Batch','32']].map(([k,v])=>`<div style="display:flex;justify-content:space-between;font-size:7px;margin-bottom:2px"><span style="color:#666">${k}</span><span style="color:#a855f7">${v}</span></div>`).join('')}
            </div>
          </div>
          <div style="background:#0d0d1a;border:1px solid #1e1e2e;border-radius:6px;padding:6px">
            <div style="font-size:8px;color:#888;margin-bottom:4px">Loss Curve</div>
            <svg viewBox="0 0 240 35" style="width:100%"><polyline points="0,30 40,22 80,16 120,12 160,9 200,7 240,6" fill="none" stroke="#a855f7" stroke-width="1.5" stroke-dasharray="none"/></svg>
          </div></div>`,
      },
      {
        id: 's4', name: 'Experiments', tech: 'Next.js', description: 'Experiment tracking',
        x: 620, y: 240, connectsTo: [],
        html: `<div style="width:100%;height:100%;background:#070711;padding:10px;font-family:system-ui">
          <div style="font-size:10px;font-weight:600;color:#fff;margin-bottom:8px">Experiment Tracking</div>
          <div style="background:#0d0d1a;border:1px solid #1e1e2e;border-radius:6px;overflow:hidden">
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;padding:5px 8px;border-bottom:1px solid #1e1e2e">
              ${['Name','Accuracy','Loss','Status'].map(h=>`<div style="font-size:7px;color:#555;font-weight:600">${h}</div>`).join('')}
            </div>
            ${[['exp_001','94.2%','0.082','✓ Done','#22c55e'],['exp_002','91.8%','0.124','⟳ Running','#6366f1'],['exp_003','89.4%','0.189','✕ Failed','#ef4444'],['exp_004','—','—','◷ Queued','#888']].map(([n,a,l,s,c])=>`<div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;padding:4px 8px;border-bottom:1px solid #0d0d1a"><div style="font-size:7px;color:#aaa">${n}</div><div style="font-size:7px;color:#22c55e">${a}</div><div style="font-size:7px;color:#f97316">${l}</div><div style="font-size:7px;color:${c}">${s}</div></div>`).join('')}
          </div></div>`,
      },
      {
        id: 's5', name: 'Model Hub', tech: 'Next.js', description: 'Deploy and share models',
        x: 620, y: 400, connectsTo: [],
        html: `<div style="width:100%;height:100%;background:#070711;padding:10px;font-family:system-ui">
          <div style="font-size:10px;font-weight:600;color:#fff;margin-bottom:8px">Model Hub</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
            ${[['🧠','GPT-Mini v2','NLP · 345M params','Deployed'],['👁️','ViT-Small','Vision · 22M params','Staging'],['🔊','Whisper-S','Audio · 74M params','Deployed'],['⚡','TurboNet','Custom · 12M params','Draft']].map(([e,n,d,s])=>`<div style="background:#0d0d1a;border:1px solid #1e1e2e;border-radius:6px;padding:7px">
              <div style="display:flex;align-items:center;gap:5px;margin-bottom:4px"><span style="font-size:14px">${e}</span><div><div style="font-size:8px;color:#fff">${n}</div><div style="font-size:7px;color:#555">${d}</div></div></div>
              <div style="font-size:7px;color:${s==='Deployed'?'#22c55e':s==='Staging'?'#f97316':'#666'};background:${s==='Deployed'?'rgba(34,197,94,0.1)':s==='Staging'?'rgba(124,92,255,0.1)':'rgba(100,100,100,0.1)'};border-radius:3px;padding:1px 6px;display:inline-block">${s}</div>
            </div>`).join('')}
          </div></div>`,
      },
    ],
  },
  {
    id: 'healthcare-clinic',
    name: 'Healthcare Clinic',
    description: 'Modern medical clinic website with appointment booking',
    category: 'Healthcare',
    icon: '🏥',
    tags: ['medical', 'clinic', 'booking', 'health'],
    techStack: 'Next.js',
    connections: [
      { id: 'hc1', source: 'h1', target: 'h2' },
      { id: 'hc2', source: 'h1', target: 'h3' },
    ],
    screens: [
      {
        id: 'h1', name: 'Home', tech: 'Next.js', description: 'Clinic landing page',
        x: 60, y: 200, connectsTo: ['h2', 'h3'],
        viewportWidth: 1440, viewportHeight: 900,
        html: `<div style="width:100%;height:100%;background:#ffffff;font-family:system-ui">
          <div style="display:flex;align-items:center;justify-content:space-between;padding:16px 32px;border-bottom:1px solid #eee">
            <div style="font-size:18px;font-weight:700;color:#0ea5e9">MediCare+</div>
            <div style="display:flex;gap:16px;font-size:12px;color:#555"><span>Services</span><span>Doctors</span><span>Contact</span></div>
            <div style="background:#0ea5e9;color:#fff;padding:8px 16px;border-radius:20px;font-size:12px;font-weight:600">Book Appointment</div>
          </div>
          <div style="padding:60px 32px;display:flex;align-items:center;background:#f0f9ff">
            <div style="flex:1">
              <div style="font-size:36px;font-weight:800;color:#0f172a;line-height:1.2;margin-bottom:16px">Your Health Is Our Top Priority</div>
              <div style="font-size:14px;color:#64748b;margin-bottom:24px;max-width:400px">Comprehensive medical care for you and your family with world-class specialists and state-of-the-art facilities.</div>
              <div style="display:flex;gap:12px">
                <div style="background:#0ea5e9;color:#fff;padding:12px 24px;border-radius:8px;font-size:12px;font-weight:600">Find a Doctor</div>
                <div style="background:#fff;color:#0ea5e9;border:1px solid #0ea5e9;padding:12px 24px;border-radius:8px;font-size:12px;font-weight:600">Our Services</div>
              </div>
            </div>
            <div style="flex:1;display:flex;justify-content:flex-end">
              <div style="width:300px;height:300px;background:#e0f2fe;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:80px">🩺</div>
            </div>
          </div>
          <div style="padding:40px 32px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:24px">
            ${[['Primary Care','👩‍⚕️'],['Cardiology','❤️'],['Pediatrics','🧸']].map(([t,i])=>`<div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:24px;text-align:center;box-shadow:0 4px 6px -1px rgba(0,0,0,0.05)"><div style="font-size:32px;margin-bottom:12px">${i}</div><div style="font-size:16px;font-weight:600;color:#0f172a;margin-bottom:8px">${t}</div><div style="font-size:11px;color:#64748b">Expert care tailored to your needs.</div></div>`).join('')}
          </div>
        </div>`,
      },
      {
        id: 'h2', name: 'Booking', tech: 'Next.js', description: 'Appointment booking form',
        x: 600, y: 100, connectsTo: [],
        viewportWidth: 1440, viewportHeight: 900,
        html: `<div style="width:100%;height:100%;background:#f8fafc;font-family:system-ui;display:flex;align-items:center;justify-content:center;padding:40px">
          <div style="background:#fff;width:500px;border-radius:16px;padding:32px;box-shadow:0 10px 15px -3px rgba(0,0,0,0.1)">
            <div style="font-size:20px;font-weight:700;color:#0f172a;margin-bottom:4px">Book an Appointment</div>
            <div style="font-size:12px;color:#64748b;margin-bottom:24px">Please fill out the form below to schedule your visit.</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
              <div><div style="font-size:10px;font-weight:600;color:#475569;margin-bottom:6px">First Name</div><div style="height:36px;border:1px solid #cbd5e1;border-radius:6px"></div></div>
              <div><div style="font-size:10px;font-weight:600;color:#475569;margin-bottom:6px">Last Name</div><div style="height:36px;border:1px solid #cbd5e1;border-radius:6px"></div></div>
            </div>
            <div style="margin-bottom:16px"><div style="font-size:10px;font-weight:600;color:#475569;margin-bottom:6px">Service Department</div><div style="height:36px;border:1px solid #cbd5e1;border-radius:6px;display:flex;align-items:center;padding:0 12px;font-size:12px;color:#94a3b8">Select a service...</div></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:24px">
              <div><div style="font-size:10px;font-weight:600;color:#475569;margin-bottom:6px">Date</div><div style="height:36px;border:1px solid #cbd5e1;border-radius:6px"></div></div>
              <div><div style="font-size:10px;font-weight:600;color:#475569;margin-bottom:6px">Time</div><div style="height:36px;border:1px solid #cbd5e1;border-radius:6px"></div></div>
            </div>
            <div style="background:#0ea5e9;color:#fff;height:40px;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:600">Confirm Booking</div>
          </div>
        </div>`,
      },
      {
        id: 'h3', name: 'Doctors', tech: 'Next.js', description: 'Meet our doctors',
        x: 600, y: 400, connectsTo: [],
        viewportWidth: 1440, viewportHeight: 900,
        html: `<div style="width:100%;height:100%;background:#ffffff;font-family:system-ui;padding:40px">
          <div style="text-align:center;margin-bottom:40px">
            <div style="font-size:24px;font-weight:700;color:#0f172a;margin-bottom:8px">Meet Our Specialists</div>
            <div style="font-size:12px;color:#64748b">Experienced professionals dedicated to your well-being.</div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:24px;max-width:800px;margin:0 auto">
            ${[['Dr. Sarah Jenkins','Cardiologist','👩‍⚕️'],['Dr. Michael Chen','Neurologist','👨‍⚕️'],['Dr. Emily Parker','Pediatrician','👩‍⚕️']].map(([n,s,i])=>`<div style="border:1px solid #e2e8f0;border-radius:12px;overflow:hidden"><div style="height:140px;background:#f1f5f9;display:flex;align-items:center;justify-content:center;font-size:48px">${i}</div><div style="padding:16px"><div style="font-size:14px;font-weight:600;color:#0f172a">${n}</div><div style="font-size:11px;color:#0ea5e9;margin-bottom:12px">${s}</div><div style="font-size:10px;color:#64748b;line-height:1.5">Board-certified specialist with over 15 years of clinical experience.</div></div></div>`).join('')}
          </div>
        </div>`,
      }
    ],
  },
  {
    id: 'personal-portfolio',
    name: 'Personal Portfolio',
    description: 'Clean, modern portfolio website for freelancers',
    category: 'Website',
    icon: '👨‍💻',
    tags: ['portfolio', 'freelance', 'personal', 'resume'],
    techStack: 'Next.js',
    connections: [
      { id: 'pc1', source: 'p1', target: 'p2' },
      { id: 'pc2', source: 'p1', target: 'p3' },
    ],
    screens: [
      {
        id: 'p1', name: 'Home', tech: 'Next.js', description: 'Portfolio homepage',
        x: 60, y: 200, connectsTo: ['p2', 'p3'],
        viewportWidth: 1440, viewportHeight: 900,
        html: `<div style="width:100%;height:100%;background:#111827;color:#f9fafb;font-family:system-ui">
          <div style="display:flex;align-items:center;justify-content:space-between;padding:24px 48px">
            <div style="font-size:16px;font-weight:800;letter-spacing:1px">ALEX.DEV</div>
            <div style="display:flex;gap:24px;font-size:12px;color:#9ca3af"><span>Work</span><span>About</span><span>Contact</span></div>
          </div>
          <div style="padding:80px 48px;max-width:800px">
            <div style="font-size:14px;color:#10b981;font-weight:600;margin-bottom:16px">Hi, my name is</div>
            <div style="font-size:56px;font-weight:800;line-height:1.1;margin-bottom:8px">Alex Developer.</div>
            <div style="font-size:48px;font-weight:700;color:#9ca3af;line-height:1.1;margin-bottom:24px">I build things for the web.</div>
            <div style="font-size:16px;color:#6b7280;line-height:1.6;margin-bottom:40px;max-width:500px">I'm a software engineer specializing in building (and occasionally designing) exceptional digital experiences. Currently focused on accessible, human-centered products.</div>
            <div style="display:inline-block;border:1px solid #10b981;color:#10b981;padding:12px 24px;border-radius:4px;font-size:14px;font-weight:600">Check out my work!</div>
          </div>
        </div>`,
      },
      {
        id: 'p2', name: 'Projects', tech: 'Next.js', description: 'Project showcase',
        x: 600, y: 100, connectsTo: [],
        viewportWidth: 1440, viewportHeight: 900,
        html: `<div style="width:100%;height:100%;background:#111827;color:#f9fafb;font-family:system-ui;padding:48px">
          <div style="font-size:24px;font-weight:700;margin-bottom:32px;display:flex;align-items:center;gap:16px"><span style="color:#10b981;font-size:16px">01.</span> Some Things I've Built<div style="height:1px;background:#374151;flex:1;max-width:200px"></div></div>
          <div style="display:flex;flex-direction:column;gap:40px">
            ${[['FinTech Dashboard','A comprehensive dashboard for financial data visualization.','React, Node.js, D3'],['E-Commerce App','Full-stack marketplace with real-time inventory.','Next.js, Stripe, Tailwind']].map(([t,d,s],i)=>`<div style="display:flex;gap:24px;background:#1f2937;padding:24px;border-radius:8px"><div style="width:200px;height:120px;background:#374151;border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:32px">💻</div><div style="flex:1"><div style="font-size:10px;color:#10b981;margin-bottom:4px">Featured Project</div><div style="font-size:18px;font-weight:700;margin-bottom:12px">${t}</div><div style="font-size:12px;color:#9ca3af;line-height:1.5;margin-bottom:12px">${d}</div><div style="font-size:10px;color:#6b7280">${s}</div></div></div>`).join('')}
          </div>
        </div>`,
      },
      {
        id: 'p3', name: 'Contact', tech: 'Next.js', description: 'Get in touch',
        x: 600, y: 400, connectsTo: [],
        viewportWidth: 1440, viewportHeight: 900,
        html: `<div style="width:100%;height:100%;background:#111827;color:#f9fafb;font-family:system-ui;display:flex;align-items:center;justify-content:center;text-align:center;padding:48px">
          <div style="max-width:500px">
            <div style="font-size:14px;color:#10b981;font-weight:600;margin-bottom:12px">02. What's Next?</div>
            <div style="font-size:40px;font-weight:800;margin-bottom:16px">Get In Touch</div>
            <div style="font-size:14px;color:#9ca3af;line-height:1.6;margin-bottom:32px">Although I'm not currently looking for any new opportunities, my inbox is always open. Whether you have a question or just want to say hi, I'll try my best to get back to you!</div>
            <div style="display:inline-block;border:1px solid #10b981;color:#10b981;padding:12px 24px;border-radius:4px;font-size:14px;font-weight:600">Say Hello</div>
          </div>
        </div>`,
      }
    ]
  },
  {
    id: 'travel-agency',
    name: 'Travel Agency',
    description: 'Beautiful travel booking and destination discovery',
    category: 'Travel',
    icon: '✈️',
    tags: ['travel', 'booking', 'agency', 'destinations'],
    techStack: 'Next.js',
    connections: [
      { id: 'tc1', source: 't1', target: 't2' },
    ],
    screens: [
      {
        id: 't1', name: 'Home', tech: 'Next.js', description: 'Hero and search',
        x: 60, y: 200, connectsTo: ['t2'],
        viewportWidth: 1440, viewportHeight: 900,
        html: `<div style="width:100%;height:100%;background:#ffffff;font-family:system-ui">
          <div style="height:60vh;background:linear-gradient(rgba(0,0,0,0.3),rgba(0,0,0,0.6)),url('https://images.unsplash.com/photo-1499856871958-5b9627545d1a?auto=format&fit=crop&w=1200&q=80') center/cover;position:relative">
            <div style="display:flex;align-items:center;justify-content:space-between;padding:24px 40px;color:#fff">
              <div style="font-size:20px;font-weight:800">Wanderlust.</div>
              <div style="display:flex;gap:24px;font-size:12px;font-weight:500"><span>Destinations</span><span>Tours</span><span>Reviews</span></div>
              <div style="border:1px solid #fff;padding:8px 16px;border-radius:20px;font-size:12px">Sign In</div>
            </div>
            <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);text-align:center;color:#fff;width:100%;padding:0 20px">
              <div style="font-size:48px;font-weight:800;margin-bottom:16px">Explore The World</div>
              <div style="font-size:16px;margin-bottom:32px">Discover amazing places at exclusive deals</div>
              <div style="background:#fff;border-radius:30px;padding:8px;max-width:600px;margin:0 auto;display:flex;gap:8px">
                <div style="flex:1;padding:8px 16px;text-align:left"><div style="font-size:9px;color:#888;font-weight:600;text-transform:uppercase">Location</div><div style="font-size:12px;color:#111;font-weight:500">Where are you going?</div></div>
                <div style="width:1px;background:#eee;margin:4px 0"></div>
                <div style="flex:1;padding:8px 16px;text-align:left"><div style="font-size:9px;color:#888;font-weight:600;text-transform:uppercase">Date</div><div style="font-size:12px;color:#111;font-weight:500">Add dates</div></div>
                <div style="background:#ef4444;color:#fff;padding:0 24px;border-radius:24px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600">Search</div>
              </div>
            </div>
          </div>
          <div style="padding:40px">
            <div style="font-size:24px;font-weight:700;color:#111;margin-bottom:24px">Popular Destinations</div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:24px">
              ${[['Paris','France','https://images.unsplash.com/photo-1502602898657-3e90760b646e?auto=format&fit=crop&w=400&q=80'],['Kyoto','Japan','https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=400&q=80'],['Santorini','Greece','https://images.unsplash.com/photo-1613395877344-13d4a8e0d49e?auto=format&fit=crop&w=400&q=80']].map(([c,cn,i])=>`<div style="height:240px;border-radius:12px;background:linear-gradient(to top, rgba(0,0,0,0.7) 0%, transparent 50%),url('${i}') center/cover;display:flex;align-items:flex-end;padding:20px;color:#fff"><div style="width:100%"><div style="font-size:18px;font-weight:700">${c}</div><div style="font-size:12px">${cn}</div></div></div>`).join('')}
            </div>
          </div>
        </div>`,
      },
      {
        id: 't2', name: 'Destination', tech: 'Next.js', description: 'Destination details',
        x: 600, y: 200, connectsTo: [],
        viewportWidth: 1440, viewportHeight: 900,
        html: `<div style="width:100%;height:100%;background:#fafafa;font-family:system-ui;padding:40px">
          <div style="display:flex;gap:32px">
            <div style="flex:2">
              <div style="height:360px;border-radius:16px;background:url('https://images.unsplash.com/photo-1502602898657-3e90760b646e?auto=format&fit=crop&w=800&q=80') center/cover;margin-bottom:24px"></div>
              <div style="font-size:28px;font-weight:800;color:#111;margin-bottom:8px">Paris, France</div>
              <div style="font-size:12px;color:#666;line-height:1.6;margin-bottom:24px">Experience the magic of the City of Light. From the iconic Eiffel Tower to the charming streets of Montmartre, Paris offers an unforgettable blend of history, culture, and romance.</div>
              <div style="font-size:16px;font-weight:700;color:#111;margin-bottom:12px">Highlights</div>
              <div style="display:flex;gap:12px;margin-bottom:24px">
                ${['Eiffel Tower','Louvre Museum','Seine Cruise'].map(h=>`<div style="background:#eee;padding:6px 12px;border-radius:16px;font-size:11px;color:#444">${h}</div>`).join('')}
              </div>
            </div>
            <div style="flex:1">
              <div style="background:#fff;border-radius:16px;padding:24px;box-shadow:0 10px 25px -5px rgba(0,0,0,0.05);border:1px solid #eee">
                <div style="font-size:24px;font-weight:800;color:#111;margin-bottom:4px">$1,299 <span style="font-size:12px;color:#888;font-weight:400">/ person</span></div>
                <div style="display:flex;align-items:center;gap:4px;font-size:12px;color:#111;font-weight:600;margin-bottom:24px">⭐ 4.8 (124 reviews)</div>
                <div style="border:1px solid #ddd;border-radius:8px;margin-bottom:16px">
                  <div style="padding:12px;border-bottom:1px solid #ddd;display:flex;justify-content:space-between"><div style="font-size:10px;font-weight:600;color:#111">CHECK-IN</div><div style="font-size:10px;color:#666">Add date</div></div>
                  <div style="padding:12px;display:flex;justify-content:space-between"><div style="font-size:10px;font-weight:600;color:#111">GUESTS</div><div style="font-size:10px;color:#666">2 guests</div></div>
                </div>
                <div style="background:#ef4444;color:#fff;padding:14px;border-radius:8px;text-align:center;font-size:14px;font-weight:700;margin-bottom:16px">Reserve Now</div>
                <div style="text-align:center;font-size:11px;color:#888">You won't be charged yet</div>
              </div>
            </div>
          </div>
        </div>`,
      }
    ]
  },
  {
    id: 'glass-login',
    name: 'Glassmorphism Login',
    description: 'Modern glassmorphism login screen with dark colorful background',
    category: 'Website',
    icon: '✨',
    tags: ['login', 'auth', 'glassmorphism', 'dark'],
    techStack: 'Next.js',
    connections: [],
    screens: [
      {
        id: 'g1', name: 'Login', tech: 'Next.js', description: 'Glass login page',
        x: 60, y: 200, connectsTo: [],
        viewportWidth: 1440, viewportHeight: 900,
        html: `<div style="width:100%;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui;background-color:#0a0514;position:relative;overflow:hidden">
          
          <div style="position:absolute;bottom:-10%;left:10%;width:40%;height:60%;background:radial-gradient(ellipse at center, rgba(30,100,255,0.4) 0%, transparent 70%);filter:blur(60px);opacity:0.8"></div>
          <div style="position:absolute;bottom:-10%;right:10%;width:40%;height:60%;background:radial-gradient(ellipse at center, rgba(200,40,150,0.4) 0%, transparent 70%);filter:blur(60px);opacity:0.8"></div>
          <div style="position:absolute;bottom:-20%;left:40%;width:30%;height:50%;background:radial-gradient(ellipse at center, rgba(255,120,0,0.4) 0%, transparent 70%);filter:blur(60px);opacity:0.8"></div>

          <div style="position:relative;z-index:10;background:rgba(255, 255, 255, 0.03);backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);border:1px solid rgba(255, 255, 255, 0.08);border-radius:16px;padding:48px 40px;width:100%;max-width:440px;box-shadow:0 25px 50px -12px rgba(0, 0, 0, 0.5)">
            <div style="font-size:20px;font-weight:500;color:#fff;margin-bottom:36px;letter-spacing:0.5px">Login</div>
            
            <div style="margin-bottom:24px">
              <input type="text" placeholder="User name" style="width:100%;background:rgba(0, 0, 0, 0.3);border:1px solid rgba(255, 255, 255, 0.06);border-radius:8px;padding:14px 16px;color:#fff;font-size:13px;outline:none;box-sizing:border-box" />
            </div>
            
            <div style="margin-bottom:12px">
              <input type="password" placeholder="Password" style="width:100%;background:rgba(0, 0, 0, 0.3);border:1px solid rgba(255, 255, 255, 0.06);border-radius:8px;padding:14px 16px;color:#fff;font-size:13px;outline:none;box-sizing:border-box" />
            </div>
            
            <div style="text-align:right;margin-bottom:40px">
              <a href="#" style="color:#f97316;font-size:11px;text-decoration:none;letter-spacing:0.3px">Forgot Password ?</a>
            </div>
            
            <button style="width:100%;background:#f97316;color:#fff;border:none;border-radius:8px;padding:12px;font-size:14px;font-weight:600;cursor:pointer;margin-bottom:32px;box-shadow:0 4px 14px 0 rgba(124, 92, 255, 0.39)">Login</button>
            
            <div style="text-align:center;font-size:11px;color:#aaa;letter-spacing:0.3px">
              Don't have an account? <a href="#" style="color:#fff;text-decoration:none;font-weight:500">Create here</a>
            </div>
          </div>
        </div>`,
      }
    ]
  }
];

export const TECH_STACKS = [
  { value: 'Next.js', label: 'Next.js', icon: '▲', color: '#fff' },
  { value: 'React', label: 'React', icon: '⚛', color: '#61dafb' },
  { value: 'Vue.js', label: 'Vue.js', icon: '◈', color: '#42b883' },
  { value: 'Nuxt.js', label: 'Nuxt.js', icon: '▲', color: '#00dc82' },
  { value: 'SvelteKit', label: 'SvelteKit', icon: '⚡', color: '#ff3e00' },
  { value: 'Node.js', label: 'Node.js', icon: '⬡', color: '#8cc84b' },
  { value: 'Express.js', label: 'Express.js', icon: '⚙', color: '#ffffff' },
  { value: 'Remix', label: 'Remix', icon: '◎', color: '#e8f2ff' },
];
