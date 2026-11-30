// Only the HTML homepage moves. ICS, years.json and API paths stay here.
if (window.location.pathname === "/" || window.location.pathname === "/index.html") {
  var target = "https://www.whu.sb/calendar/" + window.location.search + window.location.hash;
  document.getElementById("calendar-home").href = target;
  window.location.replace(target);
}
