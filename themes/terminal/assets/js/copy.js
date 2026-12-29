document.querySelectorAll('.body pre').forEach(function (pre) {
  var b = document.createElement('button');
  b.type = 'button'; b.className = 'copy'; b.textContent = '복사';
  b.addEventListener('click', function () {
    navigator.clipboard.writeText(pre.innerText).then(function () {
      b.textContent = '복사됨'; setTimeout(function () { b.textContent = '복사'; }, 1500);
    });
  });
  var box = document.createElement('div'); box.className = 'code';
  pre.parentNode.insertBefore(box, pre); box.append(pre, b);
});
