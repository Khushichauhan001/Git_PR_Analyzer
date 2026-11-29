class FakeResponse:
    def __init__(self, data, status=200, headers=None):
        self._data = data
        self.status_code = status
        self.headers = headers or {}
        self.ok = 200 <= status < 300
        self.text = str(data)

    def json(self):
        return self._data


class FakeGitHub:
    """Stands in for requests.get: routes are registered by API path."""

    def __init__(self):
        self.routes = {}
        self.calls = []

    def add(self, path, data, status=200, headers=None):
        self.routes[path] = (data, status, headers)

    def get(self, url, headers=None, params=None, timeout=None):
        path = url.replace("https://api.github.com", "")
        self.calls.append({"path": path, "headers": headers or {}, "params": params or {}})
        if path not in self.routes:
            return FakeResponse({"message": "Not Found"}, 404)
        data, status, extra = self.routes[path]
        if callable(data):
            data = data(params or {})
        return FakeResponse(data, status, extra)
