process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const https = require('https');
const fs = require('fs');
const path = require('path');

const url = 'https://raw.githubusercontent.com/intel-iot-devkit/sample-videos/master/person-bicycle-car-detection.mp4';
const dest = path.join(__dirname, '../public/login-bg.mp4');

const file = fs.createWriteStream(dest);

const download = (targetUrl) => {
  console.log('Downloading from:', targetUrl);
  const options = {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': '*/*'
    }
  };

  https.get(targetUrl, options, function(response) {
    if (response.statusCode === 301 || response.statusCode === 302) {
      console.log('Following redirect to:', response.headers.location);
      download(response.headers.location);
      return;
    }

    if (response.statusCode !== 200) {
      console.error(`Failed to get video. Status Code: ${response.statusCode}`);
      return;
    }

    response.pipe(file);
    file.on('finish', function() {
      file.close();
      console.log('Download complete and saved to:', dest);
    });
  }).on('error', function(err) {
    fs.unlink(dest, () => {});
    console.error('Error downloading:', err.message);
  });
};

download(url);
