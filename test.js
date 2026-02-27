const http = require('http');

function post(data) {
    return new Promise((resolve, reject) => {
        const req = http.request(
            'http://localhost:3000/identify',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            },
            (res) => {
                let body = '';
                res.on('data', chunk => body += chunk);
                res.on('end', () => resolve(JSON.parse(body)));
            }
        );
        req.on('error', reject);
        req.write(JSON.stringify(data));
        req.end();
    });
}

async function runTests() {
    console.log('--- Test Case 1: New Primary ---');
    console.log(await post({ email: 'lorraine@hillvalley.edu', phoneNumber: '123456' }));

    console.log('\n--- Test Case 2: New Secondary (matches email) ---');
    console.log(await post({ email: 'lorraine@hillvalley.edu', phoneNumber: '123123' }));

    console.log('\n--- Test Case 3: New Secondary (matches phone) ---');
    console.log(await post({ email: 'biff@hillvalley.edu', phoneNumber: '123456' }));

    console.log('\n--- Test Case 4: Create Second Primary ---');
    console.log(await post({ email: 'george@hillvalley.edu', phoneNumber: '987654' }));

    console.log('\n--- Test Case 5: Merge Primaries (matches both) ---');
    console.log(await post({ email: 'george@hillvalley.edu', phoneNumber: '123456' }));
}

runTests().catch(console.error);
