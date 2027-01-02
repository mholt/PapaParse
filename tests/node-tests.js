"use strict";

var Papa = require("../papaparse.js");

var fs = require('fs');
var assert = require('assert');
var PassThrough = require('stream').PassThrough;
var vm = require('vm');
var longSampleRawCsv = fs.readFileSync(__dirname + '/long-sample.csv', 'utf8');
var utf8BomSampleRawCsv = fs.readFileSync(__dirname + '/utf-8-bom-sample.csv', 'utf8');
var collectAsync = vm.runInNewContext('(async function(iterable) { var rows = []; for await (var row of iterable) { rows.push(row); } return rows; })');
var takeAsync = vm.runInNewContext('(async function(iterable, limit) { var rows = []; for await (var row of iterable) { rows.push(row); if (rows.length >= limit) break; } return rows; })');

function assertLongSampleParsedCorrectly(parsedCsv) {
	assert.equal(8, parsedCsv.data.length);
	assert.deepEqual(parsedCsv.data[0], [
		'Grant',
		'Dyer',
		'Donec.elementum@orciluctuset.example',
		'2013-11-23T02:30:31-08:00',
		'2014-05-31T01:06:56-07:00',
		'Magna Ut Associates',
		'ljenkins'
	]);
	assert.deepEqual(parsedCsv.data[7], [
		'Talon',
		'Salinas',
		'posuere.vulputate.lacus@Donecsollicitudin.example',
		'2015-01-31T09:19:02-08:00',
		'2014-12-17T04:59:18-08:00',
		'Aliquam Iaculis Incorporate',
		'Phasellus@Quisquetincidunt.example'
	]);
	assert.deepEqual(parsedCsv.meta, {
		"delimiter": ",",
		"linebreak": "\n",
		"aborted": false,
		"truncated": false,
		renamedHeaders: null,
		"cursor": 1209
	});
	assert.equal(parsedCsv.errors.length, 0);
}

describe('PapaParse', function() {
	it('synchronously parsed CSV should be correctly parsed', function() {
		assertLongSampleParsedCorrectly(Papa.parse(longSampleRawCsv));
	});

	it('Pause and resume works (Regression Test for Bug #636)', function(done) {
		this.timeout(30000);
		var mod200Rows = [
			["Etiam a dolor vitae est vestibulum","84","DEF"],
			["Etiam a dolor vitae est vestibulum","84","DEF"],
			["Lorem ipsum dolor sit","42","ABC"],
			["Etiam a dolor vitae est vestibulum","84","DEF"],
			["Etiam a dolor vitae est vestibulum","84"],
			["Lorem ipsum dolor sit","42","ABC"],
			["Etiam a dolor vitae est vestibulum","84","DEF"],
			["Etiam a dolor vitae est vestibulum","84","DEF"],
			["Lorem ipsum dolor sit","42","ABC"],
			["Lorem ipsum dolor sit","42"]
		];
		var stepped = 0;
		var dataRows = [];
		Papa.parse(fs.createReadStream(__dirname + '/verylong-sample.csv'), {
			step: function(results, parser) {
				stepped++;
				if (results)
				{
					parser.pause();
					parser.resume();
					if (results.data && stepped % 200 === 0) {
						dataRows.push(results.data);
					}
				}
			},
			complete: function() {
				assert.strictEqual(2001, stepped);
				assert.deepEqual(mod200Rows, dataRows);
				done();
			}
		});
	});

	it('asynchronously parsed CSV should be correctly parsed', function(done) {
		Papa.parse(longSampleRawCsv, {
			complete: function(parsedCsv) {
				assertLongSampleParsedCorrectly(parsedCsv);
				done();
			},
		});
	});

	it('asynchronously parsed streaming CSV should be correctly parsed', function(done) {
		Papa.parse(fs.createReadStream(__dirname + '/long-sample.csv', 'utf8'), {
			complete: function(parsedCsv) {
				assertLongSampleParsedCorrectly(parsedCsv);
				done();
			},
		});
	});

	it('reports the correct row number on FieldMismatch errors', function(done) {
		Papa.parse(fs.createReadStream(__dirname + '/verylong-sample.csv'), {
			header: true,
			fastMode: true,
			complete: function(parsedCsv) {
				assert.deepEqual(parsedCsv.errors, [
					{
						"type": "FieldMismatch",
						"code": "TooFewFields",
						"message": "Too few fields: expected 3 fields but parsed 2",
						"row": 498
					},
					{
						"type": "FieldMismatch",
						"code": "TooFewFields",
						"message": "Too few fields: expected 3 fields but parsed 2",
						"row": 998
					},
					{
						"type": "FieldMismatch",
						"code": "TooFewFields",
						"message": "Too few fields: expected 3 fields but parsed 2",
						"row": 1498
					},
					{
						"type": "FieldMismatch",
						"code": "TooFewFields",
						"message": "Too few fields: expected 3 fields but parsed 2",
						"row": 1998
					}
				]);
				assert.strictEqual(2000, parsedCsv.data.length);
				done();
			},
		});
	});

	it('piped streaming CSV should be correctly parsed', function(done) {
		var data = [];
		var readStream = fs.createReadStream(__dirname + '/long-sample.csv', 'utf8');
		var csvStream = readStream.pipe(Papa.parse(Papa.NODE_STREAM_INPUT));
		csvStream.on('data', function(item) {
			data.push(item);
		});
		csvStream.on('end', function() {
			assert.deepEqual(data[0], [
				'Grant',
				'Dyer',
				'Donec.elementum@orciluctuset.example',
				'2013-11-23T02:30:31-08:00',
				'2014-05-31T01:06:56-07:00',
				'Magna Ut Associates',
				'ljenkins'
			]);
			assert.deepEqual(data[7], [
				'Talon',
				'Salinas',
				'posuere.vulputate.lacus@Donecsollicitudin.example',
				'2015-01-31T09:19:02-08:00',
				'2014-12-17T04:59:18-08:00',
				'Aliquam Iaculis Incorporate',
				'Phasellus@Quisquetincidunt.example'
			]);
			done();
		});
	});


	it('piped streaming CSV should be correctly parsed when header is true', function(done) {
		var data = [];
		var readStream = fs.createReadStream(__dirname + '/sample-header.csv', 'utf8');
		var csvStream = readStream.pipe(Papa.parse(Papa.NODE_STREAM_INPUT, {header: true}));
		csvStream.on('data', function(item) {
			data.push(item);
		});
		csvStream.on('end', function() {
			assert.deepEqual(data[0], { title: 'test title 01', name: 'test name 01' });
			assert.deepEqual(data[1],  { title: '', name: 'test name 02' });
			done();
		});
	});

	it('should support pausing and resuming on same tick when streaming', function(done) {
		var rows = [];
		Papa.parse(fs.createReadStream(__dirname + '/long-sample.csv', 'utf8'), {
			chunk: function(results, parser) {
				rows = rows.concat(results.data);
				parser.pause();
				parser.resume();
			},
			error: function(err) {
				done(new Error(err));
			},
			complete: function() {
				assert.deepEqual(rows[0], [
					'Grant',
					'Dyer',
					'Donec.elementum@orciluctuset.example',
					'2013-11-23T02:30:31-08:00',
					'2014-05-31T01:06:56-07:00',
					'Magna Ut Associates',
					'ljenkins'
				]);
				assert.deepEqual(rows[7], [
					'Talon',
					'Salinas',
					'posuere.vulputate.lacus@Donecsollicitudin.example',
					'2015-01-31T09:19:02-08:00',
					'2014-12-17T04:59:18-08:00',
					'Aliquam Iaculis Incorporate',
					'Phasellus@Quisquetincidunt.example'
				]);
				done();
			}
		});
	});

	it('should support pausing and resuming asynchronously when streaming', function(done) {
		var rows = [];
		Papa.parse(fs.createReadStream(__dirname + '/long-sample.csv', 'utf8'), {
			chunk: function(results, parser) {
				rows = rows.concat(results.data);
				parser.pause();
				setTimeout(function() {
					parser.resume();
				}, 200);
			},
			error: function(err) {
				done(new Error(err));
			},
			complete: function() {
				assert.deepEqual(rows[0], [
					'Grant',
					'Dyer',
					'Donec.elementum@orciluctuset.example',
					'2013-11-23T02:30:31-08:00',
					'2014-05-31T01:06:56-07:00',
					'Magna Ut Associates',
					'ljenkins'
				]);
				assert.deepEqual(rows[7], [
					'Talon',
					'Salinas',
					'posuere.vulputate.lacus@Donecsollicitudin.example',
					'2015-01-31T09:19:02-08:00',
					'2014-12-17T04:59:18-08:00',
					'Aliquam Iaculis Incorporate',
					'Phasellus@Quisquetincidunt.example'
				]);
				done();
			}
		});
	});

	it('handles errors in beforeFirstChunk', function(done) {
		var expectedError = new Error('test');
		Papa.parse(fs.createReadStream(__dirname + '/long-sample.csv', 'utf8'), {
			beforeFirstChunk: function() {
				throw expectedError;
			},
			error: function(err) {
				assert.deepEqual(err, expectedError);
				done();
			}
		});
	});

	it('handles errors in chunk', function(done) {
		var expectedError = new Error('test');
		Papa.parse(fs.createReadStream(__dirname + '/long-sample.csv', 'utf8'), {
			chunk: function() {
				throw expectedError;
			},
			error: function(err) {
				assert.deepEqual(err, expectedError);
				done();
			}
		});
	});

	it('handles errors in step', function(done) {
		var expectedError = new Error('test');
		Papa.parse(fs.createReadStream(__dirname + '/long-sample.csv', 'utf8'), {
			step: function() {
				throw expectedError;
			},
			error: function(err) {
				assert.deepEqual(err, expectedError);
				done();
			}
		});
	});

	it('handles utf-8 BOM encoded files', function(done) {
		Papa.parse(utf8BomSampleRawCsv, {
			header: true,
			complete: function(parsedCsv) {
				assert.deepEqual(parsedCsv.data[0], { A: 'X', B: 'Y', C: 'Z' });
				done();
			}
		});
	});

	it('unparses cross-realm and subclass Dates as ISO strings', function() {
		class SubDate extends Date {}
		var crossRealmDate = vm.runInNewContext('new Date(0)');
		var crossRealmInvalidDate = vm.runInNewContext('new Date("not a date")');
		var spoofedDate = {};
		spoofedDate[Symbol.toStringTag] = 'Date';
		spoofedDate.toString = function() { return 'spoofed'; };
		var taggedDate = new Date(0);
		Object.defineProperty(taggedDate, Symbol.toStringTag, { value: 'Timestamp' });
		var taggedInvalidDate = new Date(NaN);
		Object.defineProperty(taggedInvalidDate, Symbol.toStringTag, { value: 'Timestamp' });

		var actual = Papa.unparse([
			[new Date(0)],
			[crossRealmDate],
			[new SubDate(0)],
			[new SubDate('not a date')],
			[crossRealmInvalidDate],
			[spoofedDate],
			[taggedDate],
			[taggedInvalidDate]
		]);

		assert.strictEqual(actual, [
			'1970-01-01T00:00:00.000Z',
			'1970-01-01T00:00:00.000Z',
			'1970-01-01T00:00:00.000Z',
			'',
			'',
			'spoofed',
			'1970-01-01T00:00:00.000Z',
			''
		].join('\r\n'));
	});

	it('supports async iteration over CSV strings', async function() {
		var rows = await collectAsync(Papa.parse(longSampleRawCsv, { asyncIteration: true }));
		assert.strictEqual(rows.length, 8);
		assert.deepEqual(rows[0], [
			'Grant',
			'Dyer',
			'Donec.elementum@orciluctuset.example',
			'2013-11-23T02:30:31-08:00',
			'2014-05-31T01:06:56-07:00',
			'Magna Ut Associates',
			'ljenkins'
		]);
		assert.deepEqual(rows[7], [
			'Talon',
			'Salinas',
			'posuere.vulputate.lacus@Donecsollicitudin.example',
			'2015-01-31T09:19:02-08:00',
			'2014-12-17T04:59:18-08:00',
			'Aliquam Iaculis Incorporate',
			'Phasellus@Quisquetincidunt.example'
		]);
	});

	it('supports async iteration over readable streams with options and chunking', async function() {
		var rows = await collectAsync(Papa.parse(fs.createReadStream(__dirname + '/long-sample.csv', 'utf8'), {
			asyncIteration: true,
			chunkSize: 120
		}));
		assert.strictEqual(rows.length, 8);
		assert.strictEqual(rows[0][0], 'Grant');
		assert.strictEqual(rows[7][0], 'Talon');

		var headerRows = await collectAsync(Papa.parse('name,count,active\nalpha,1,true\n\nbeta,2,false', {
			asyncIteration: true,
			header: true,
			dynamicTyping: true,
			skipEmptyLines: true
		}));
		assert.deepEqual(headerRows, [
			{ name: 'alpha', count: 1, active: true },
			{ name: 'beta', count: 2, active: false }
		]);
	});

	it('supports async iteration with preview and empty input', async function() {
		var previewRows = await collectAsync(Papa.parse('a,b\n1,2\n3,4\n5,6', {
			asyncIteration: true,
			header: true,
			preview: 2
		}));
		assert.deepEqual(previewRows, [
			{ a: '1', b: '2' },
			{ a: '3', b: '4' }
		]);

		var emptyRows = await collectAsync(Papa.parse('', { asyncIteration: true }));
		assert.deepEqual(emptyRows, []);
	});

	it('starts lazily and pauses between rows during async iteration', async function() {
		var seen = [];
		var iterable = Papa.parse('a\nb\nc', {
			asyncIteration: true,
			transform: function(value) {
				seen.push(value);
				return value;
			}
		});
		assert.deepEqual(seen, []);

		var iterator = iterable[Symbol.asyncIterator]();
		var first = await iterator.next();
		assert.deepEqual(first, { value: ['a'], done: false });
		assert.deepEqual(seen, ['a']);

		var second = await iterator.next();
		assert.deepEqual(second, { value: ['b'], done: false });
		assert.deepEqual(seen, ['a', 'b']);

		await iterator.return();
		var afterReturn = await iterator.next();
		assert.deepEqual(afterReturn, { value: undefined, done: true });
		assert.deepEqual(seen, ['a', 'b']);
	});

	it('stops parsing and cleans up stream listeners on early break', async function() {
		var stream = new PassThrough();
		var iterable = Papa.parse(stream, { asyncIteration: true });
		var pending = takeAsync(iterable, 1);

		stream.write('a,b\n1,2\n3,4\n');
		var rows = await pending;
		assert.deepEqual(rows, [['a', 'b']]);
		assert.strictEqual(stream.listenerCount('data'), 0);
		assert.strictEqual(stream.listenerCount('end'), 0);
		assert.strictEqual(stream.listenerCount('error'), 0);
		stream.end();
	});

	it('cleans up stream listeners when return is called before first row', async function() {
		var parsed = 0;
		var stream = new PassThrough();
		var iterator = Papa.parse(stream, {
			asyncIteration: true,
			transform: function(value) {
				parsed++;
				return value;
			}
		})[Symbol.asyncIterator]();

		var pending = iterator.next();
		assert.strictEqual(stream.listenerCount('data'), 1);

		var closed = await iterator.return();
		assert.deepEqual(closed, { value: undefined, done: true });
		assert.deepEqual(await pending, { value: undefined, done: true });
		assert.strictEqual(stream.listenerCount('data'), 0);
		assert.strictEqual(stream.listenerCount('end'), 0);
		assert.strictEqual(stream.listenerCount('error'), 0);

		stream.write('a,b\n1,2\n');
		await new Promise(function(resolve) { setImmediate(resolve); });
		assert.strictEqual(parsed, 0);
		assert.strictEqual(stream.listenerCount('data'), 0);
		stream.end();
	});

	it('cleans up stream listeners when return is called while waiting between chunks', async function() {
		var seen = [];
		var stream = new PassThrough();
		var iterator = Papa.parse(stream, {
			asyncIteration: true,
			transform: function(value) {
				seen.push(value);
				return value;
			}
		})[Symbol.asyncIterator]();

		var p1 = iterator.next();
		stream.write('a,b\n');
		assert.deepEqual(await p1, { value: ['a', 'b'], done: false });
		assert.deepEqual(seen, ['a', 'b']);

		var p2 = iterator.next();
		var closed = await iterator.return();
		assert.deepEqual(closed, { value: undefined, done: true });
		assert.deepEqual(await p2, { value: undefined, done: true });
		assert.strictEqual(stream.listenerCount('data'), 0);
		assert.strictEqual(stream.listenerCount('end'), 0);
		assert.strictEqual(stream.listenerCount('error'), 0);

		stream.write('1,2\n3,4\n');
		await new Promise(function(resolve) { setImmediate(resolve); });
		assert.deepEqual(seen, ['a', 'b']);
		assert.strictEqual(stream.listenerCount('data'), 0);
		assert.strictEqual(stream.listenerCount('end'), 0);
		assert.strictEqual(stream.listenerCount('error'), 0);
		stream.end();
	});

	it('handles concurrent next calls cleanly', async function() {
		var stream = new PassThrough();
		var iterator = Papa.parse(stream, { asyncIteration: true })[Symbol.asyncIterator]();
		var p1 = iterator.next();
		var p2 = iterator.next();
		var p3 = iterator.next();

		stream.end('a\nb');
		var results = await Promise.all([p1, p2, p3]);
		assert.deepEqual(results, [
			{ value: ['a'], done: false },
			{ value: ['b'], done: false },
			{ value: undefined, done: true }
		]);
	});

	it('rejects on stream and transform errors during async iteration', async function() {
		var streamErr = new Error('stream boom');
		var stream = new PassThrough();
		var streamPromise = collectAsync(Papa.parse(stream, { asyncIteration: true }));
		var streamRejected = streamPromise.then(
			function() { throw new Error('expected rejection'); },
			function(err) { return err; }
		);
		setImmediate(function() {
			stream.emit('error', streamErr);
		});
		assert.strictEqual(await streamRejected, streamErr);

		var transformErr = new Error('transform boom');
		var rowCount = 0;
		var transformPromise = collectAsync(Papa.parse('a\nb\nc', {
			asyncIteration: true,
			transform: function(value) {
				rowCount++;
				if (rowCount === 2)
					throw transformErr;
				return value;
			}
		}));
		var transformRejected = transformPromise.then(
			function() { throw new Error('expected rejection'); },
			function(err) { return err; }
		);
		assert.strictEqual(await transformRejected, transformErr);
	});

	it('rejects all concurrent next calls with the same error', async function() {
		var streamErr = new Error('concurrent boom');
		var stream = new PassThrough();
		var iterator = Papa.parse(stream, { asyncIteration: true })[Symbol.asyncIterator]();
		var p1 = iterator.next().then(function() { return null; }, function(err) { return err; });
		var p2 = iterator.next().then(function() { return null; }, function(err) { return err; });
		var p3 = iterator.next().then(function() { return null; }, function(err) { return err; });

		setImmediate(function() {
			stream.emit('error', streamErr);
		});
		assert.deepEqual(await Promise.all([p1, p2, p3]), [streamErr, streamErr, streamErr]);
		assert.deepEqual(await iterator.next(), { value: undefined, done: true });
	});

	it('pauses and resumes Node streams between yielded rows', async function() {
		var stream = new PassThrough();
		var iterator = Papa.parse(stream, { asyncIteration: true })[Symbol.asyncIterator]();
		var firstPromise = iterator.next();

		stream.write('a,b\n1,2\n');
		assert.deepEqual(await firstPromise, { value: ['a', 'b'], done: false });
		assert.strictEqual(stream.isPaused(), true);

		assert.deepEqual(await iterator.next(), { value: ['1', '2'], done: false });
		assert.strictEqual(stream.isPaused(), true);

		var thirdPromise = iterator.next();
		stream.end('3,4\n');
		assert.deepEqual(await thirdPromise, { value: ['3', '4'], done: false });
		assert.deepEqual(await iterator.next(), { value: undefined, done: true });
	});

	it('rejects on async FileReader onload errors and aborts reader on return', async function() {
		var origFileReader = global.FileReader;
		var readers = [];

		function MockFileReader() {
			this.readyState = 0;
			this.aborted = false;
			this.onload = null;
			this.onerror = null;
			readers.push(this);
		}
		MockFileReader.prototype.readAsText = function(input) {
			var self = this;
			this.readyState = 1;
			setImmediate(function() {
				if (self.aborted || !self.onload)
					return;
				self.readyState = 2;
				self.onload({ target: { result: input.content } });
			});
		};
		MockFileReader.prototype.abort = function() {
			this.aborted = true;
			this.readyState = 2;
		};

		global.FileReader = MockFileReader;
		try {
			var makeFile = function(content) {
				return {
					content: content,
					size: content.length,
					slice: function(start, end) {
						return { content: content.slice(start, end) };
					}
				};
			};

			var transformErr = new Error('file transform boom');
			var seen = 0;
			var rejected = collectAsync(Papa.parse(makeFile('a,b\n1,2\n3,4\n'), {
				asyncIteration: true,
				transform: function(value) {
					seen++;
					if (seen === 2)
						throw transformErr;
					return value;
				}
			})).then(
				function() { throw new Error('expected rejection'); },
				function(err) { return err; }
			);
			assert.strictEqual(await rejected, transformErr);

			readers = [];
			var iterator = Papa.parse(makeFile('a,b\n1,2\n'), { asyncIteration: true })[Symbol.asyncIterator]();
			var pending = iterator.next();
			assert.strictEqual(readers.length, 1);
			var closed = await iterator.return();
			assert.deepEqual(closed, { value: undefined, done: true });
			assert.strictEqual(readers[0].aborted, true);
			assert.strictEqual(readers[0].onload, null);
			assert.deepEqual(await pending, { value: undefined, done: true });
		}
		finally {
			if (origFileReader === undefined)
				delete global.FileReader;
			else
				global.FileReader = origFileReader;
		}
	});

	it('rejects on async XHR onload errors and aborts request on return', async function() {
		var origXHR = global.XMLHttpRequest;
		var requests = [];

		function MockXHR() {
			this.readyState = 0;
			this.status = 200;
			this.statusText = 'OK';
			this.responseText = 'a,b\n1,2\n3,4\n';
			this.aborted = false;
			this.onload = null;
			this.onerror = null;
			this.ontimeout = null;
			requests.push(this);
		}
		MockXHR.prototype.open = function() {};
		MockXHR.prototype.setRequestHeader = function() {};
		MockXHR.prototype.getResponseHeader = function() { return null; };
		MockXHR.prototype.send = function() {
			var self = this;
			this.readyState = 1;
			setImmediate(function() {
				if (self.aborted || !self.onload)
					return;
				self.readyState = 4;
				self.onload();
			});
		};
		MockXHR.prototype.abort = function() {
			this.aborted = true;
			this.readyState = 4;
		};

		global.XMLHttpRequest = MockXHR;
		try {
			var transformErr = new Error('xhr transform boom');
			var seen = 0;
			var rejected = collectAsync(Papa.parse('https://example.test/data.csv', {
				download: true,
				asyncIteration: true,
				transform: function(value) {
					seen++;
					if (seen === 2)
						throw transformErr;
					return value;
				}
			})).then(
				function() { throw new Error('expected rejection'); },
				function(err) { return err; }
			);
			assert.strictEqual(await rejected, transformErr);

			requests = [];
			var iterator = Papa.parse('https://example.test/data.csv', {
				download: true,
				asyncIteration: true
			})[Symbol.asyncIterator]();
			var pending = iterator.next();
			assert.strictEqual(requests.length, 1);
			var closed = await iterator.return();
			assert.deepEqual(closed, { value: undefined, done: true });
			assert.strictEqual(requests[0].aborted, true);
			assert.strictEqual(requests[0].onload, null);
			assert.deepEqual(await pending, { value: undefined, done: true });
		}
		finally {
			if (origXHR === undefined)
				delete global.XMLHttpRequest;
			else
				global.XMLHttpRequest = origXHR;
		}
	});

	it('rejects incompatible options with asyncIteration', function() {
		assert.throws(function() {
			Papa.parse(Papa.NODE_STREAM_INPUT, { asyncIteration: true });
		}, /NODE_STREAM_INPUT/);
		assert.throws(function() {
			Papa.parse('a,b', { asyncIteration: true, step: function() {} });
		}, /callbacks/);
		assert.throws(function() {
			Papa.parse('a,b', { asyncIteration: true, chunk: function() {} });
		}, /callbacks/);
		assert.throws(function() {
			Papa.parse('a,b', { asyncIteration: true, complete: function() {} });
		}, /callbacks/);
		assert.throws(function() {
			Papa.parse('a,b', { asyncIteration: true, error: function() {} });
		}, /callbacks/);
	});
});
