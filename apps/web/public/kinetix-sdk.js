// Kinetix host SDK: put an AI-hosted room inside your own app or site.
//
//   <script src="https://YOUR-KINETIX-SERVER/kinetix-sdk.js"></script>
//   const kinetix = Kinetix({ baseUrl: 'https://YOUR-KINETIX-SERVER', apiKey: '...' });
//   const room = await kinetix.createRoom({ event: 'mock-auction', material: '' });
//   kinetix.mountHost(document.querySelector('#stage'), room);    // the shared screen (QR, live state)
//   kinetix.mountPlayer(document.querySelector('#seat'), room);   // a participant's seat
//   await kinetix.start(room);                                     // or let the host screen's Start button do it
//   const { phase, state } = await kinetix.getRoom(room);          // poll for live state and the final report
//
// Create rooms from your server if you use an API key: a key in browser code is visible to everyone.
(function (global) {
  function Kinetix(options) {
    var baseUrl = String((options && options.baseUrl) || location.origin).replace(/\/$/, '');
    var apiKey = options && options.apiKey;

    function call(method, path, body, hostKey) {
      var headers = { 'content-type': 'application/json' };
      if (apiKey) headers['x-api-key'] = apiKey;
      if (hostKey) headers['x-host-key'] = hostKey;
      return fetch(baseUrl + '/api/v1' + path, { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined }).then(
        function (res) {
          return res.json().then(function (data) {
            if (!res.ok) throw new Error(data.error || 'request_failed');
            return data;
          });
        },
      );
    }

    function mount(element, src) {
      var frame = document.createElement('iframe');
      frame.src = src;
      frame.allow = 'microphone; autoplay';
      frame.style.cssText = 'width:100%;height:100%;min-height:600px;border:0';
      element.replaceChildren(frame);
      return frame;
    }

    return {
      listEvents: function () {
        return call('GET', '/events');
      },
      createRoom: function (params) {
        return call('POST', '/rooms', { event: params.event, material: params.material });
      },
      getRoom: function (room) {
        return call('GET', '/rooms/' + room.roomId, null, room.hostKey);
      },
      start: function (room) {
        return call('POST', '/rooms/' + room.roomId + '/start', null, room.hostKey);
      },
      end: function (room) {
        return call('POST', '/rooms/' + room.roomId + '/end', null, room.hostKey);
      },
      mountHost: function (element, room) {
        return mount(element, room.hostUrl);
      },
      mountPlayer: function (element, room) {
        return mount(element, room.joinUrl);
      },
    };
  }
  global.Kinetix = Kinetix;
})(window);
