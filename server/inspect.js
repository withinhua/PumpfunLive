const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ 
    headless: false,  // Show browser for debugging
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  
  const page = await browser.newPage();
  
  // Set session cookie
  await page.setCookie({ 
    name: 'session', 
    value: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJhZGRyZXNzIjoiRk5VaWF6U0hDOE1ZVXJRcEVobnBZYjJrY1JVYzY1aG9OV3Yydm5ESFBIcUoiLCJyb2xlcyI6WyJ1c2VyIl0sImlhdCI6MTc1OTM5OTc3OCwiZXhwIjoxNzYxOTkxNzc4fQ.Dk31dZEUpuZR3rHw9_5EWMr38YIGJkDuDwAGGXuoqPk',
    domain: 'pump.fun'
  });
  
  try {
    await page.goto('https://pump.fun/coin/6xqNCAy8Joo3X6xJSQB91APonrQ8skqq3kvLMTZasRKo', {
      waitUntil: 'networkidle2',
      timeout: 60000
    });
    
    console.log('Page loaded, waiting for chat...');
    await new Promise(resolve => setTimeout(resolve, 5000));
    
    // Inspect page structure
    const pageInfo = await page.evaluate(() => {
      // Find all elements with text content that might be chat
      const allElements = Array.from(document.querySelectorAll('*'));
      const chatCandidates = allElements.filter(el => {
        const text = el.innerText || '';
        const className = el.className || '';
        const id = el.id || '';
        
        return (
          text.includes('chat') || 
          className.toLowerCase().includes('chat') ||
          id.toLowerCase().includes('chat') ||
          text.includes('message') ||
          className.toLowerCase().includes('message') ||
          id.toLowerCase().includes('message')
        );
      });
      
      return {
        chatCandidates: chatCandidates.map(el => ({
          tagName: el.tagName,
          className: el.className,
          id: el.id,
          innerText: (el.innerText || '').substring(0, 100),
          outerHTML: el.outerHTML.substring(0, 200)
        })),
        
        // Also check for common chat patterns
        allDivs: Array.from(document.querySelectorAll('div')).map(div => ({
          className: div.className,
          id: div.id,
          innerText: (div.innerText || '').substring(0, 50)
        })).filter(div => div.innerText.length > 0)
      };
    });
    
    console.log('=== CHAT CANDIDATES ===');
    pageInfo.chatCandidates.forEach((candidate, i) => {
      console.log(`\n${i + 1}. ${candidate.tagName}`);
      console.log(`   Class: ${candidate.className}`);
      console.log(`   ID: ${candidate.id}`);
      console.log(`   Text: ${candidate.innerText}`);
      console.log(`   HTML: ${candidate.outerHTML}`);
    });
    
    console.log('\n=== ALL DIVS WITH TEXT ===');
    pageInfo.allDivs.slice(0, 20).forEach((div, i) => {
      console.log(`${i + 1}. ${div.className} | ${div.id} | ${div.innerText}`);
    });
    
    // Keep browser open for manual inspection
    console.log('\nBrowser will stay open for 30 seconds for manual inspection...');
    await new Promise(resolve => setTimeout(resolve, 30000));
    
  } catch (error) {
    console.error('Error:', error);
  }
  
  await browser.close();
})();

